export function FoldCorner(props: { testid: string; label: string; word: string; onFold: () => void }) {
  return (
    <button
      type="button"
      class="nb-fold"
      data-testid={props.testid}
      aria-label={props.label}
      onClick={(e) => {
        e.stopPropagation();
        props.onFold();
      }}
    >
      <svg viewBox="0 0 64 64" aria-hidden="true" class="nb-fold-flap">
        <path d="M0 0 H64 L0 64 Z" class="nb-fold-back" />
        <path d="M64 0 L0 64" class="nb-fold-edge" />
      </svg>
      <span class="nb-fold-word" aria-hidden="true">
        {props.word}
      </span>
    </button>
  );
}
