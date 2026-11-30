export function CheckIcon(props: { readonly class?: string | undefined }) {
  return (
    <svg
      aria-hidden="true"
      class={props.class}
      data-icon="check"
      viewBox="0 0 24 24"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
