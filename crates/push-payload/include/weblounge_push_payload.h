#ifndef WEBLOUNGE_PUSH_PAYLOAD_H
#define WEBLOUNGE_PUSH_PAYLOAD_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/* Bytes lent for one call; data may be NULL only when len is 0, and len is at most PTRDIFF_MAX.
 * An internal error aborts the process rather than returning. */
typedef struct {
  const uint8_t *data;
  size_t len;
} WebloungeBytes;

/* Returns the prepare_notification JSON, or NULL for a NULL pointer or non-UTF-8 string.
 * Release the result with weblounge_string_free. */
char *weblounge_prepare_notification(WebloungeBytes ciphertext,
                                     WebloungeBytes private_key_pkcs8,
                                     WebloungeBytes auth,
                                     const char *network_label,
                                     const char *nickname);

/* Returns body with the unread-count line, or NULL for a NULL pointer or non-UTF-8 string.
 * new_messages is a template whose first {count} becomes the number, e.g. "{count} new messages".
 * Release the result with weblounge_string_free. */
char *weblounge_counted_notification_body(const char *body,
                                          uint32_t count,
                                          const char *new_messages);

/* Whether a channel's chatter line sounds: it does unless its conversation still shows chatter
 * (has_shown, from shown_ms) less than notify-rules' quiet spell older. Times are Unix ms. */
bool weblounge_chatter_sounds(uint64_t line_ms, bool has_shown, uint64_t shown_ms);

/* Releases a string this library returned; NULL is ignored. */
void weblounge_string_free(char *value);

#endif
