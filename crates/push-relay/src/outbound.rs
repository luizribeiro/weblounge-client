use std::{
    collections::{HashMap, HashSet},
    net::{IpAddr, Ipv4Addr, Ipv6Addr},
    sync::{Arc, Mutex},
    time::{Duration, SystemTime},
};

use aes_gcm::{
    Aes128Gcm, Nonce,
    aead::{Aead as _, KeyInit as _},
};
use async_trait::async_trait;
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use hkdf::Hkdf;
use p256::{
    PublicKey, SecretKey, ecdh::EphemeralSecret, ecdsa::SigningKey,
    elliptic_curve::sec1::ToEncodedPoint as _, pkcs8::DecodePrivateKey as _,
};
use rand_core::{OsRng, RngCore as _};
use reqwest::{
    Certificate, StatusCode,
    header::{HeaderMap, RETRY_AFTER},
    redirect::Policy,
};
use serde::Serialize;
use sha2::Sha256;
use url::Url;

use crate::{
    Error, Result,
    jwt::{sign_es256, unix_seconds},
    target::{PushTarget, WebPushTarget},
};

const DNS_LOOKUP_TIMEOUT: Duration = Duration::from_secs(5);
const DELIVERY_TIMEOUT: Duration = Duration::from_secs(15);

/// An opaque home push and the device target that should receive it.
#[derive(Clone, Debug)]
pub struct Delivery {
    pub(crate) route_id: String,
    pub(crate) target: PushTarget,
    pub(crate) body: Vec<u8>,
    pub(crate) ttl: u32,
    pub(crate) urgency: Urgency,
}

/// RFC 8030 delivery priority forwarded to the browser push service.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Urgency {
    /// Very low priority.
    VeryLow,
    /// Low priority.
    Low,
    /// Normal priority.
    Normal,
    /// High priority.
    High,
}

impl Urgency {
    pub(crate) fn from_stored(value: &str) -> Self {
        match value {
            "very-low" => Self::VeryLow,
            "low" => Self::Low,
            "high" => Self::High,
            _ => Self::Normal,
        }
    }
}

impl std::fmt::Display for Urgency {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(match self {
            Self::VeryLow => "very-low",
            Self::Low => "low",
            Self::Normal => "normal",
            Self::High => "high",
        })
    }
}

impl Delivery {
    /// Constructs a Web Push delivery from a stored browser subscription.
    #[must_use]
    pub fn web_push(
        route_id: impl Into<String>,
        endpoint: impl Into<String>,
        p256dh: impl Into<String>,
        auth: impl Into<String>,
        body: Vec<u8>,
        ttl: u32,
    ) -> Self {
        Self {
            route_id: route_id.into(),
            target: PushTarget::WebPush(WebPushTarget {
                endpoint: endpoint.into(),
                p256dh: p256dh.into(),
                auth: auth.into(),
            }),
            body,
            ttl,
            urgency: Urgency::Normal,
        }
    }

    /// Overrides the default normal delivery priority.
    #[must_use]
    pub fn with_urgency(mut self, urgency: Urgency) -> Self {
        self.urgency = urgency;
        self
    }

    /// The opaque route identifier included in the declarative envelope.
    #[must_use]
    pub fn route_id(&self) -> &str {
        &self.route_id
    }

    /// The encrypted home payload, unchanged.
    #[must_use]
    pub fn body(&self) -> &[u8] {
        &self.body
    }

    /// The home-provided lifetime in seconds.
    #[must_use]
    pub fn ttl(&self) -> u32 {
        self.ttl
    }

    /// The priority forwarded to the browser push service.
    #[must_use]
    pub fn urgency(&self) -> Urgency {
        self.urgency
    }

    /// The browser push-service endpoint, for a Web Push target.
    #[must_use]
    pub fn endpoint(&self) -> Option<&str> {
        match &self.target {
            PushTarget::WebPush(target) => Some(&target.endpoint),
            PushTarget::Apns(_) => None,
        }
    }
}

/// The only push-service outcomes that affect relay state.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PushOutcome {
    /// The push service accepted the message.
    Accepted,
    /// The browser subscription is permanently gone.
    Dead,
}

/// Boundary between route handling and platform delivery.
#[async_trait]
pub trait PushSender: Send + Sync + 'static {
    /// Wraps, encrypts, signs, and sends one opaque home push.
    async fn send(&self, delivery: Delivery) -> Result<PushOutcome>;

    /// Whether devices may register APNs targets, which needs a configured APNs key.
    fn delivers_apns(&self) -> bool {
        false
    }
}

/// Fully prepared request passed to the no-redirect HTTP transport.
#[derive(Clone, Debug)]
pub struct OutboundRequest {
    /// Browser push-service URL.
    pub endpoint: Url,
    /// Validated address to which the hostname must be pinned.
    pub address: std::net::SocketAddr,
    /// Home-provided lifetime in seconds.
    pub ttl: u32,
    /// Home-provided RFC 8030 priority.
    pub urgency: Urgency,
    /// Relay VAPID authorization header.
    pub authorization: String,
    /// RFC 8291 encrypted body.
    pub body: Vec<u8>,
}

/// The parts of a push service's answer that decide what the relay does next.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct UpstreamResponse {
    /// The HTTP status.
    pub status: StatusCode,
    /// The delay the push service asked for in `Retry-After`, if it sent a readable one.
    pub retry_after: Option<Duration>,
}

impl From<StatusCode> for UpstreamResponse {
    fn from(status: StatusCode) -> Self {
        Self {
            status,
            retry_after: None,
        }
    }
}

/// HTTP seam used by integration tests to act as a push service.
#[async_trait]
pub trait HttpTransport: Send + Sync + 'static {
    /// Sends one request without following redirects.
    async fn send(&self, request: OutboundRequest) -> Result<UpstreamResponse>;
}

#[derive(Clone)]
struct ReqwestTransport {
    root: Option<Certificate>,
    clients: Arc<Mutex<HashMap<(String, std::net::SocketAddr), reqwest::Client>>>,
}

impl ReqwestTransport {
    fn production() -> Self {
        Self {
            root: None,
            clients: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    #[cfg(any(test, feature = "push-e2e"))]
    fn with_root_certificate(root: Certificate) -> Self {
        Self {
            root: Some(root),
            clients: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    fn client_for(&self, host: &str, address: std::net::SocketAddr) -> Result<reqwest::Client> {
        let key = (host.to_owned(), address);
        let cache = self
            .clients
            .lock()
            .map_err(|_| Error::Config("HTTP client cache is unavailable".to_owned()))?;
        if let Some(client) = cache.get(&key) {
            return Ok(client.clone());
        }
        drop(cache);
        let mut builder = reqwest::Client::builder()
            .no_proxy()
            .redirect(Policy::none())
            .connect_timeout(Duration::from_secs(10))
            .timeout(DELIVERY_TIMEOUT)
            .resolve(host, address);
        if let Some(root) = &self.root {
            builder = builder.add_root_certificate(root.clone());
        }
        let client = builder.build()?;
        let mut cache = self
            .clients
            .lock()
            .map_err(|_| Error::Config("HTTP client cache is unavailable".to_owned()))?;
        Ok(cache.entry(key).or_insert(client).clone())
    }

    #[cfg(test)]
    fn client_count(&self) -> usize {
        self.clients.lock().expect("client cache").len()
    }
}

impl std::fmt::Debug for ReqwestTransport {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let cached_clients = self.clients.lock().map_or(0, |clients| clients.len());
        formatter
            .debug_struct("ReqwestTransport")
            .field("cached_clients", &cached_clients)
            .finish_non_exhaustive()
    }
}

#[async_trait]
impl HttpTransport for ReqwestTransport {
    async fn send(&self, request: OutboundRequest) -> Result<UpstreamResponse> {
        let host = request
            .endpoint
            .host_str()
            .ok_or_else(|| Error::TargetRefused("endpoint has no host".to_owned()))?;
        let client = self.client_for(host, request.address)?;
        client
            .post(request.endpoint)
            .header("TTL", request.ttl)
            .header("Urgency", request.urgency.to_string())
            .header("Content-Encoding", "aes128gcm")
            .header("Content-Type", "application/octet-stream")
            .header("Authorization", request.authorization)
            .body(request.body)
            .send()
            .await
            .map(|response| UpstreamResponse {
                status: response.status(),
                retry_after: retry_after(
                    response.headers(),
                    time::OffsetDateTime::now_utc().into(),
                ),
            })
            .map_err(upstream_error)
    }
}

/// Reads `Retry-After` as delta-seconds or an HTTP-date, counting a past date as no wait.
fn retry_after(headers: &HeaderMap, now: SystemTime) -> Option<Duration> {
    let value = headers.get(RETRY_AFTER)?.to_str().ok()?.trim();
    value.parse().map(Duration::from_secs).ok().or_else(|| {
        let date = httpdate::parse_http_date(value).ok()?;
        Some(date.duration_since(now).unwrap_or_default())
    })
}

/// An unreachable push service is the target's problem; any other failure is the request's.
pub(crate) fn upstream_error(error: reqwest::Error) -> Error {
    if error.is_connect() {
        Error::DeliveryUnavailable
    } else {
        Error::Http(error)
    }
}

/// DNS seam used to validate every endpoint both at registration and delivery time.
#[async_trait]
pub trait DnsResolver: Send + Sync + 'static {
    /// Resolves every address advertised for a host and port.
    async fn resolve(&self, host: &str, port: u16) -> Result<Vec<IpAddr>>;
}

#[derive(Clone, Debug)]
struct SystemDns;

#[async_trait]
impl DnsResolver for SystemDns {
    async fn resolve(&self, host: &str, port: u16) -> Result<Vec<IpAddr>> {
        let addresses = tokio::net::lookup_host((host, port))
            .await
            .map_err(|_| Error::TargetRefused("DNS resolution failed".to_owned()))?;
        Ok(addresses.map(|address| address.ip()).collect())
    }
}

/// Allowlist and public-address checks for browser push subscriptions.
#[derive(Clone)]
pub struct EndpointValidator {
    allowed_hosts: Arc<HashSet<String>>,
    allowed_suffixes: Arc<Vec<String>>,
    resolver: Arc<dyn DnsResolver>,
    dns_timeout: Duration,
    allow_documentation_addresses: bool,
}

impl std::fmt::Debug for EndpointValidator {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("EndpointValidator")
            .field("allowed_hosts", &self.allowed_hosts)
            .field("allowed_suffixes", &self.allowed_suffixes)
            .finish_non_exhaustive()
    }
}

impl EndpointValidator {
    /// Uses the Web Push services supported by the first relay slice.
    #[must_use]
    pub fn production() -> Self {
        let mut validator = Self::new(
            [
                "fcm.googleapis.com",
                "updates.push.services.mozilla.com",
                "web.push.apple.com",
            ],
            Arc::new(SystemDns),
        );
        validator.allowed_suffixes = Arc::new(vec![".notify.windows.com".to_owned()]);
        validator
    }

    /// Constructs a validator with an explicit allowlist and resolver.
    #[must_use]
    pub fn new(
        allowed_hosts: impl IntoIterator<Item = impl Into<String>>,
        resolver: Arc<dyn DnsResolver>,
    ) -> Self {
        Self {
            allowed_hosts: Arc::new(allowed_hosts.into_iter().map(Into::into).collect()),
            allowed_suffixes: Arc::new(Vec::new()),
            resolver,
            dns_timeout: DNS_LOOKUP_TIMEOUT,
            allow_documentation_addresses: false,
        }
    }

    /// Constructs the validator used only by the full-system Web Push fixture.
    #[cfg(feature = "push-e2e")]
    #[must_use]
    pub fn push_e2e(target_hosts: impl IntoIterator<Item = impl Into<String>>) -> Self {
        let mut validator = Self::new(target_hosts, Arc::new(SystemDns));
        validator.allow_documentation_addresses = true;
        validator
    }

    #[cfg(test)]
    fn with_dns_timeout(mut self, timeout: Duration) -> Self {
        self.dns_timeout = timeout;
        self
    }

    /// Validates the URL and every current DNS answer, returning pinned addresses IPv4 first.
    ///
    /// # Errors
    ///
    /// Returns an error for malformed, disallowed, unresolvable, or non-public targets.
    pub async fn validate(&self, endpoint: &Url) -> Result<Vec<std::net::SocketAddr>> {
        if endpoint.scheme() != "https"
            || !endpoint.username().is_empty()
            || endpoint.password().is_some()
            || endpoint.fragment().is_some()
        {
            return Err(Error::TargetRefused(
                "endpoint must be an HTTPS URL without credentials or a fragment".to_owned(),
            ));
        }
        let host = endpoint
            .host_str()
            .ok_or_else(|| Error::TargetRefused("endpoint has no host".to_owned()))?;
        if !self.host_is_allowed(host) {
            return Err(Error::TargetRefused(
                "endpoint host is not an allowed push service".to_owned(),
            ));
        }
        let port = endpoint
            .port_or_known_default()
            .ok_or_else(|| Error::TargetRefused("endpoint has no port".to_owned()))?;
        if port != 443 {
            return Err(Error::TargetRefused(
                "push-service endpoint must use port 443".to_owned(),
            ));
        }
        let addresses = tokio::time::timeout(self.dns_timeout, self.resolver.resolve(host, port))
            .await
            .map_err(|_| Error::TargetRefused("DNS resolution timed out".to_owned()))??;
        if addresses.is_empty()
            || addresses
                .iter()
                .any(|address| !self.address_is_allowed(*address))
        {
            return Err(Error::TargetRefused(
                "endpoint resolves to a non-public address".to_owned(),
            ));
        }
        let mut addresses: Vec<_> = addresses
            .into_iter()
            .map(|address| std::net::SocketAddr::new(address, port))
            .collect();
        addresses.sort_by_key(std::net::SocketAddr::is_ipv6);
        Ok(addresses)
    }

    fn address_is_allowed(&self, address: IpAddr) -> bool {
        if self.allow_documentation_addresses
            && matches!(address, IpAddr::V4(address) if address.is_documentation())
        {
            return true;
        }
        is_public(address)
    }

    fn host_is_allowed(&self, host: &str) -> bool {
        self.allowed_hosts.contains(host)
            || self
                .allowed_suffixes
                .iter()
                .any(|suffix| host.ends_with(suffix))
    }
}

/// Production Web Push sender, using a relay-owned VAPID key.
#[derive(Clone)]
pub struct WebPushSender {
    vapid_key: Arc<SigningKey>,
    vapid_public: Arc<Vec<u8>>,
    targets: EndpointValidator,
    transport: Arc<dyn HttpTransport>,
}

impl std::fmt::Debug for WebPushSender {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("WebPushSender")
            .field("vapid_public", &URL_SAFE_NO_PAD.encode(&*self.vapid_public))
            .field("targets", &self.targets)
            .finish_non_exhaustive()
    }
}

impl WebPushSender {
    /// Parses the relay key up front and constructs the sender.
    ///
    /// # Errors
    ///
    /// Returns an error when the key is not a PEM-encoded P-256 private key.
    pub fn new(vapid_key: &[u8], targets: EndpointValidator) -> Result<Self> {
        Self::with_transport(vapid_key, targets, Arc::new(ReqwestTransport::production()))
    }

    /// Constructs the sender used only by the full-system Web Push fixture.
    ///
    /// # Errors
    ///
    /// Returns an error when the relay key or test root certificate is invalid.
    #[cfg(feature = "push-e2e")]
    pub fn push_e2e(
        vapid_key: &[u8],
        targets: EndpointValidator,
        root_certificate: &[u8],
    ) -> Result<Self> {
        let root = Certificate::from_pem(root_certificate)
            .map_err(|error| Error::Config(format!("invalid test CA: {error}")))?;
        Self::with_transport(
            vapid_key,
            targets,
            Arc::new(ReqwestTransport::with_root_certificate(root)),
        )
    }

    /// Constructs a sender with an explicit no-redirect transport.
    ///
    /// # Errors
    ///
    /// Returns an error when the key is not a PEM-encoded P-256 private key.
    pub fn with_transport(
        vapid_key: &[u8],
        targets: EndpointValidator,
        transport: Arc<dyn HttpTransport>,
    ) -> Result<Self> {
        let pem = std::str::from_utf8(vapid_key)
            .map_err(|_| Error::Crypto("VAPID key is not PEM text".to_owned()))?;
        let secret = SecretKey::from_pkcs8_pem(pem)
            .or_else(|_| SecretKey::from_sec1_pem(pem))
            .map_err(|_| Error::Crypto("VAPID key is not a P-256 private key".to_owned()))?;
        let public = secret
            .public_key()
            .to_encoded_point(false)
            .as_bytes()
            .to_vec();
        Ok(Self {
            vapid_key: Arc::new(SigningKey::from(secret)),
            vapid_public: Arc::new(public),
            targets,
            transport,
        })
    }
}

#[derive(Serialize)]
struct Envelope<'a> {
    web_push: u16,
    mutable: bool,
    notification: Notification<'a>,
}

#[derive(Serialize)]
struct Notification<'a> {
    title: &'static str,
    navigate: &'static str,
    data: NotificationData<'a>,
}

#[derive(Serialize)]
struct NotificationData<'a> {
    r: &'a str,
    c: String,
}

#[async_trait]
impl PushSender for WebPushSender {
    async fn send(&self, delivery: Delivery) -> Result<PushOutcome> {
        let PushTarget::WebPush(target) = &delivery.target else {
            return Err(Error::DeliveryUnavailable);
        };
        let endpoint = Url::parse(&target.endpoint)
            .map_err(|_| Error::TargetRefused("endpoint is not a URL".to_owned()))?;
        let target_host = endpoint
            .host_str()
            .ok_or_else(|| Error::TargetRefused("endpoint has no host".to_owned()))?
            .to_owned();
        let addresses = self
            .targets
            .validate(&endpoint)
            .await
            .map_err(|error| match error {
                Error::TargetRefused(_) => Error::DeliveryUnavailable,
                other => other,
            })?;
        let envelope = serde_json::to_vec(&Envelope {
            web_push: 8030,
            mutable: true,
            notification: Notification {
                title: "New message",
                navigate: "/",
                data: NotificationData {
                    r: &delivery.route_id,
                    c: URL_SAFE_NO_PAD.encode(&delivery.body),
                },
            },
        })
        .map_err(|error| Error::BadRequest(error.to_string()))?;
        let payload = encrypt_payload(&envelope, &target.p256dh, &target.auth)?;
        let authorization = vapid_authorization(
            &self.vapid_key,
            &self.vapid_public,
            &endpoint.origin().ascii_serialization(),
        )?;

        let response = tokio::time::timeout(DELIVERY_TIMEOUT, async {
            for address in addresses {
                match self
                    .transport
                    .send(OutboundRequest {
                        endpoint: endpoint.clone(),
                        address,
                        ttl: delivery.ttl,
                        urgency: delivery.urgency,
                        authorization: authorization.clone(),
                        body: payload.clone(),
                    })
                    .await
                {
                    Ok(response) => return Ok(response),
                    Err(Error::DeliveryUnavailable) => {}
                    Err(error) => return Err(error),
                }
            }
            Err(Error::DeliveryUnavailable)
        })
        .await
        .map_err(|_| Error::DeliveryUnavailable)??;
        let outcome = match response.status {
            status if status.is_success() => Ok(PushOutcome::Accepted),
            StatusCode::NOT_FOUND | StatusCode::GONE => Ok(PushOutcome::Dead),
            _ => Err(Error::PushServiceUnavailable {
                retry_after: response.retry_after,
            }),
        };
        log_upstream_delivery(&target_host, response.status, None, &outcome);
        outcome
    }
}

/// Logs a push service's answer with only its host, never the target address or payload.
pub(crate) fn log_upstream_delivery(
    target_host: &str,
    status: StatusCode,
    reason: Option<&str>,
    outcome: &Result<PushOutcome>,
) {
    tracing::info!(
        target_host,
        status = status.as_u16(),
        reason,
        outcome = match outcome {
            Ok(PushOutcome::Accepted) => "accepted",
            Ok(PushOutcome::Dead) => "dead",
            Err(_) => "rejected",
        },
        "upstream delivery"
    );
}

fn encrypt_payload(content: &[u8], p256dh: &str, auth: &str) -> Result<Vec<u8>> {
    let recipient_bytes = URL_SAFE_NO_PAD
        .decode(p256dh)
        .map_err(|_| Error::Crypto("subscription key is not base64url".to_owned()))?;
    let recipient = PublicKey::from_sec1_bytes(&recipient_bytes)
        .map_err(|_| Error::Crypto("subscription key is not P-256".to_owned()))?;
    let auth = URL_SAFE_NO_PAD
        .decode(auth)
        .map_err(|_| Error::Crypto("subscription auth is not base64url".to_owned()))?;

    let sender_secret = EphemeralSecret::random(&mut OsRng);
    let sender_public = sender_secret.public_key().to_encoded_point(false);
    let shared = sender_secret.diffie_hellman(&recipient);
    let mut key_info = b"WebPush: info\0".to_vec();
    key_info.extend_from_slice(&recipient_bytes);
    key_info.extend_from_slice(sender_public.as_bytes());
    let auth_prk = Hkdf::<Sha256>::new(Some(&auth), shared.raw_secret_bytes().as_slice());
    let mut ikm = [0_u8; 32];
    auth_prk
        .expand(&key_info, &mut ikm)
        .map_err(|_| Error::Crypto("could not derive Web Push input key".to_owned()))?;

    let mut salt = [0_u8; 16];
    OsRng.fill_bytes(&mut salt);
    let content_prk = Hkdf::<Sha256>::new(Some(&salt), &ikm);
    let mut key = [0_u8; 16];
    let mut nonce = [0_u8; 12];
    content_prk
        .expand(b"Content-Encoding: aes128gcm\0", &mut key)
        .map_err(|_| Error::Crypto("could not derive Web Push content key".to_owned()))?;
    content_prk
        .expand(b"Content-Encoding: nonce\0", &mut nonce)
        .map_err(|_| Error::Crypto("could not derive Web Push nonce".to_owned()))?;
    let mut plaintext = content.to_vec();
    plaintext.push(2);
    let cipher = Aes128Gcm::new_from_slice(&key)
        .map_err(|_| Error::Crypto("could not initialize Web Push cipher".to_owned()))?;
    let ciphertext = cipher
        .encrypt(Nonce::from_slice(&nonce), plaintext.as_ref())
        .map_err(|_| Error::Crypto("could not encrypt Web Push payload".to_owned()))?;

    let mut body = Vec::with_capacity(86 + ciphertext.len());
    body.extend_from_slice(&salt);
    body.extend_from_slice(&4_096_u32.to_be_bytes());
    body.push(65);
    body.extend_from_slice(sender_public.as_bytes());
    body.extend_from_slice(&ciphertext);
    Ok(body)
}

#[derive(Serialize)]
struct VapidHeader {
    typ: &'static str,
    alg: &'static str,
}

#[derive(Serialize)]
struct VapidClaims<'a> {
    aud: &'a str,
    exp: u64,
    sub: &'static str,
}

fn vapid_authorization(key: &SigningKey, public: &[u8], audience: &str) -> Result<String> {
    let token = sign_es256(
        key,
        &VapidHeader {
            typ: "JWT",
            alg: "ES256",
        },
        &VapidClaims {
            aud: audience,
            exp: unix_seconds()? + 12 * 60 * 60,
            sub: "mailto:push@weblounge.org",
        },
    )?;
    Ok(format!(
        "vapid t={token},k={}",
        URL_SAFE_NO_PAD.encode(public)
    ))
}

fn is_public(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(address) => {
            let octets = address.octets();
            !(address.is_private()
                || address.is_loopback()
                || address.is_link_local()
                || address.is_broadcast()
                || address.is_documentation()
                || address.is_multicast()
                || address.is_unspecified()
                || octets[0] == 0
                || (octets[0] == 100 && (64..=127).contains(&octets[1]))
                || (octets[0] == 192 && octets[1] == 0 && octets[2] == 0)
                || (octets[0] == 192 && octets[1] == 88 && octets[2] == 99)
                || (octets[0] == 198 && matches!(octets[1], 18 | 19))
                || octets[0] >= 240)
        }
        IpAddr::V6(address) => {
            let segments = address.segments();
            if let Some(mapped) = address.to_ipv4_mapped() {
                return is_public(IpAddr::V4(mapped));
            }
            if segments[..6] == [0; 6] {
                return is_public(IpAddr::V4(embedded_v4(segments[6], segments[7])));
            }
            if segments[..6] == [0x0064, 0xff9b, 0, 0, 0, 0] {
                return is_public(IpAddr::V4(embedded_v4(segments[6], segments[7])));
            }
            if segments[..3] == [0x0064, 0xff9b, 1]
                && segments[4] & 0xff00 == 0
                && segments[5].trailing_zeros() >= 8
            {
                let [first, second] = segments[3].to_be_bytes();
                let [_, third] = segments[4].to_be_bytes();
                let [fourth, _] = segments[5].to_be_bytes();
                return is_public(IpAddr::V4(Ipv4Addr::new(first, second, third, fourth)));
            }
            if segments[0] == 0x2002 {
                return is_public(IpAddr::V4(embedded_v4(segments[1], segments[2])));
            }
            if segments[..2] == [0x2001, 0] {
                let server = embedded_v4(segments[2], segments[3]);
                let client = embedded_v4(!segments[6], !segments[7]);
                return is_public(IpAddr::V4(server)) && is_public(IpAddr::V4(client));
            }

            is_global_ipv6(address)
        }
    }
}

fn embedded_v4(high: u16, low: u16) -> Ipv4Addr {
    let [first, second] = high.to_be_bytes();
    let [third, fourth] = low.to_be_bytes();
    Ipv4Addr::new(first, second, third, fourth)
}

fn is_global_ipv6(address: Ipv6Addr) -> bool {
    let segments = address.segments();
    if (segments[0] & 0xe000) != 0x2000 || (segments[0] & 0xfff0) == 0x3ff0 {
        return false;
    }
    if segments[0] == 0x2001 && (segments[1] <= 0x01ff || segments[1] == 0x0db8) {
        return false;
    }
    true
}

#[cfg(test)]
mod tests {
    use std::{
        net::IpAddr,
        sync::Arc,
        time::{Duration, SystemTime},
    };

    use async_trait::async_trait;
    use reqwest::{
        Certificate, StatusCode,
        header::{HeaderMap, RETRY_AFTER},
    };
    use url::Url;

    use super::{
        DnsResolver, EndpointValidator, HttpTransport as _, OutboundRequest, ReqwestTransport,
        UpstreamResponse, Urgency, is_public, retry_after, vapid_authorization,
    };
    use crate::{Result, test_tls::TlsServer};

    fn request(endpoint: Url, address: std::net::SocketAddr) -> OutboundRequest {
        OutboundRequest {
            endpoint,
            address,
            ttl: 60,
            urgency: Urgency::Normal,
            authorization: "vapid t=test,k=test".to_owned(),
            body: b"encrypted".to_vec(),
        }
    }

    #[tokio::test]
    async fn transport_ignores_https_proxy_and_uses_the_pinned_address() {
        let server = TlsServer::start(
            "push.example",
            b"HTTP/1.1 201 Created\r\nContent-Length: 0\r\n\r\n",
        )
        .await;
        let root = Certificate::from_der(server.certificate()).expect("test root");
        let transport = ReqwestTransport::with_root_certificate(root);

        temp_env::async_with_vars([("HTTPS_PROXY", Some("http://127.0.0.1:9"))], async {
            let response = tokio::time::timeout(
                Duration::from_secs(2),
                transport.send(request(
                    Url::parse(&format!("https://push.example:{}/send", server.port()))
                        .expect("URL"),
                    server.address(),
                )),
            )
            .await
            .expect("request completed")
            .expect("request succeeded");
            assert_eq!(response.status, StatusCode::CREATED);
            let second = transport
                .send(request(
                    Url::parse(&format!("https://push.example:{}/again", server.port()))
                        .expect("URL"),
                    server.address(),
                ))
                .await
                .expect("second request");
            assert_eq!(second.status, StatusCode::CREATED);
        })
        .await;
        assert_eq!(server.requests(), 2);
        assert_eq!(transport.client_count(), 1);
    }

    #[tokio::test]
    async fn transport_does_not_follow_redirects() {
        let destination = TlsServer::start(
            "destination.example",
            b"HTTP/1.1 204 No Content\r\nContent-Length: 0\r\n\r\n",
        )
        .await;
        let response = format!(
            "HTTP/1.1 302 Found\r\nLocation: https://destination.example:{}/stolen\r\nContent-Length: 0\r\n\r\n",
            destination.port(),
        );
        let source = TlsServer::start("push.example", response.into_bytes()).await;
        let root = Certificate::from_der(source.certificate()).expect("test root");
        let transport = ReqwestTransport::with_root_certificate(root);

        let response = transport
            .send(request(
                Url::parse(&format!("https://push.example:{}/send", source.port())).expect("URL"),
                source.address(),
            ))
            .await
            .expect("redirect response");
        assert_eq!(response.status, StatusCode::FOUND);
        assert_eq!(source.requests(), 1);
        assert_eq!(destination.requests(), 0);
    }

    #[tokio::test]
    async fn transport_reads_the_push_services_retry_after() {
        let server = TlsServer::start(
            "push.example",
            b"HTTP/1.1 429 Too Many Requests\r\nRetry-After: 30\r\nContent-Length: 0\r\n\r\n",
        )
        .await;
        let root = Certificate::from_der(server.certificate()).expect("test root");
        let transport = ReqwestTransport::with_root_certificate(root);

        let response = transport
            .send(request(
                Url::parse(&format!("https://push.example:{}/send", server.port())).expect("URL"),
                server.address(),
            ))
            .await
            .expect("throttled response");
        assert_eq!(
            response,
            UpstreamResponse {
                status: StatusCode::TOO_MANY_REQUESTS,
                retry_after: Some(Duration::from_secs(30)),
            }
        );
    }

    #[test]
    fn retry_after_reads_seconds_or_an_http_date() {
        let now = SystemTime::UNIX_EPOCH + Duration::from_secs(784_111_717);
        for (value, expected) in [
            ("120", Some(Duration::from_secs(120))),
            (" 0 ", Some(Duration::ZERO)),
            (
                "Sun, 06 Nov 1994 08:49:37 GMT",
                Some(Duration::from_secs(60)),
            ),
            ("Sun, 06 Nov 1994 08:47:37 GMT", Some(Duration::ZERO)),
            ("-5", None),
            ("soon", None),
        ] {
            let mut headers = HeaderMap::new();
            headers.insert(RETRY_AFTER, value.parse().expect("header value"));
            assert_eq!(retry_after(&headers, now), expected, "{value:?}");
        }
        assert_eq!(retry_after(&HeaderMap::new(), now), None);
    }

    #[test]
    fn vapid_header_keeps_its_exact_bytes_and_a_twelve_hour_expiry() {
        use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};

        let key = p256::ecdsa::SigningKey::from(p256::SecretKey::random(&mut rand_core::OsRng));
        let header = vapid_authorization(&key, b"public", "https://web.push.apple.com")
            .expect("VAPID header");
        let token = header
            .strip_prefix("vapid t=")
            .and_then(|rest| rest.split(',').next())
            .expect("VAPID token");
        let parts = token.split('.').collect::<Vec<_>>();
        assert_eq!(
            URL_SAFE_NO_PAD.decode(parts[0]).expect("header"),
            br#"{"typ":"JWT","alg":"ES256"}"#
        );
        let claims: serde_json::Value =
            serde_json::from_slice(&URL_SAFE_NO_PAD.decode(parts[1]).expect("claims"))
                .expect("claims JSON");
        let expiry = claims["exp"].as_u64().expect("expiry");
        let now = crate::jwt::unix_seconds().expect("clock");
        assert!((now + 12 * 60 * 60 - 5..=now + 12 * 60 * 60).contains(&expiry));
        assert_eq!(claims["aud"], "https://web.push.apple.com");
    }

    #[test]
    fn public_address_policy_rechecks_special_ipv6_encodings() {
        for address in [
            "100.64.0.1",
            "192.0.0.1",
            "192.88.99.1",
            "::ffff:10.0.0.1",
            "::127.0.0.1",
            "64:ff9b::a00:1",
            "64:ff9b:1:a00:0001::",
            "2002:0a00:0001::",
            "2001:0000:0808:0808:0000:0000:f5ff:fffe",
            "fec0::1",
            "100::1",
            "fe80::1",
            "fc00::1",
            "::1",
        ] {
            let address = address.parse::<IpAddr>().expect("test address");
            assert!(!is_public(address), "{address} must be refused");
        }

        for address in [
            "8.8.8.8",
            "2606:4700:4700::1111",
            "::ffff:8.8.8.8",
            "::8.8.8.8",
            "64:ff9b::808:808",
            "64:ff9b:1:808:0008:0800::",
            "2002:0808:0808::",
            "2001:0000:0808:0808:0000:0000:f7f7:f7f7",
        ] {
            let address = address.parse::<IpAddr>().expect("test address");
            assert!(is_public(address), "{address} must be allowed");
        }
    }

    #[derive(Debug)]
    struct HangingDns;

    #[async_trait]
    impl DnsResolver for HangingDns {
        async fn resolve(&self, _host: &str, _port: u16) -> Result<Vec<IpAddr>> {
            std::future::pending().await
        }
    }

    #[tokio::test(start_paused = true)]
    async fn dns_lookup_has_a_bounded_timeout() {
        let validator = EndpointValidator::new(["push.example"], Arc::new(HangingDns))
            .with_dns_timeout(Duration::from_secs(5));
        let result = validator
            .validate(&Url::parse("https://push.example/send").expect("URL"))
            .await;
        assert!(matches!(result, Err(crate::Error::TargetRefused(_))));
    }

    #[test]
    fn production_allows_windows_push_hosts_only_on_a_label_boundary() {
        let validator = EndpointValidator::production();
        assert!(validator.host_is_allowed("db5.notify.windows.com"));
        assert!(!validator.host_is_allowed("evilnotify.windows.com"));
        assert!(!validator.host_is_allowed("notify.windows.com.evil.example"));
    }
}
