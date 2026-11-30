export function ReadIcon(props: { readonly class?: string | undefined }) {
  return (
    <svg
      aria-hidden="true"
      class={props.class}
      data-icon="read"
      viewBox="0 0 24 24"
    >
      <path d="M18 6 7 17l-5-5" />
      <path d="m22 10-7.5 7.5L13 16" />
    </svg>
  );
}
