# Matches weblounge.org's Ergo so e2e results match production. The server's pkgs/ergochat.nix
# is the source of truth for the release, build tags and patch order; bump both together.
{ pkgs }:

let
  release = "v2.19.1";
  forkPatch =
    {
      branch,
      base ? release,
      head,
      hash,
    }:
    # fetchpatch's normalisation breaks a multi-commit .patch that touches a file twice, so each
    # branch comes as one cumulative .diff.
    pkgs.fetchpatch {
      name = "ergo-${branch}.patch";
      url = "https://github.com/luizribeiro/ergo/compare/${base}...${head}.diff";
      inherit hash;
    };
  privateMetadataAndHighlightMerge = "ebc3ce16757bb320390ccd83cfe18da15d737c7c";
in
pkgs.ergochat.overrideAttrs (previous: {
  version = pkgs.lib.removePrefix "v" release;
  src = pkgs.fetchFromGitHub {
    owner = "ergochat";
    repo = "ergo";
    rev = release;
    hash = "sha256-yzGLOpECalSOv1zBpVkyDlHGaHSsQNsAoNa2jgLpsgM=";
  };
  tags = [ "sqlite" ];
  patches =
    (previous.patches or [ ])
    ++ map forkPatch [
      {
        branch = "hs-set-api";
        head = "57855bfddf45d995d9921ef71ad1e3443e1ce5a2";
        hash = "sha256-CklNlx3AWCV5ORem5EU2iE12RIkcgsgaEtidBYeiR00=";
      }
      {
        branch = "ns-erase-api";
        head = "cf0573697722f657aee6c2bf5f338e0715a54b7e";
        hash = "sha256-x9OKZuG3Q40J3R5XXHgrIPyE4aZd5D4GeL3Dx1FANI8=";
      }
      {
        branch = "disable-service-commands";
        head = "5a94850c1faa5969dfcbb7e134f14cf776474015";
        hash = "sha256-6ARaHTjJ+nfvbbIjNPm78FZKKLW2KpVSuPyTSsdlUYs=";
      }
      {
        branch = "webpush-truncate";
        head = "cfa8b84c1206ce742cbf52754bd036ac4e0cbdf7";
        hash = "sha256-WUbTLF+DVQp7XQJxtn+DMls350sRzcg2XTwIkDpEo+w=";
      }
      {
        branch = "webpush-urgency";
        head = "4e02f19adaec7ad6cfb616f7408e599a1a6afc52";
        hash = "sha256-fLQisMdGqdD5CBlxhlN5sD2iMTWWlOhWl+rUkRU19Ec=";
      }
      {
        branch = "push-queue-drops";
        head = "0dd8d8af564666bfbe6fbbd9016124677a92cd94";
        hash = "sha256-4wiwp/277kVduru4jigYkYMfMrBERwR8VYEFDVymjvw=";
      }
      {
        branch = "highlight-word-boundary";
        head = "2bc6db532075c4ae01afe9f36c347e958bb6d6f9";
        hash = "sha256-TFTFpQS4nxABFvk9qj/s3WIwnoYVXZ04PLa4lHP0oO8=";
      }
      {
        branch = "private-metadata";
        head = "97dd88491e0089d9d024b322c0eac16d0bc9b741";
        hash = "sha256-3BQv0zJddi+cMZyxR8Kadtfn9Ve8GnH1gHkKpHXQOKM=";
      }
      {
        branch = "notify-rules";
        base = privateMetadataAndHighlightMerge;
        head = "7140221678ba3226630d235c8f5aa87ec1a4f75c";
        hash = "sha256-5ga3ukhk2WI6a5k1hO5pjMUF4oengkwMqKu/PzTYizk=";
      }
    ];
})
