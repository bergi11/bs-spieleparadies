/** Ein erklärter Schluss – als gekaufter Tipp oder im Lernweg. */
export function TippBox({ text, onZu }: { text: string; onZu?: () => void }) {
  return (
    <div className="tipp-box" role="status">
      <span className="tipp-box-symbol" aria-hidden="true">
        💡
      </span>
      <p>{text}</p>
      {onZu && (
        <button className="tipp-box-zu" onClick={onZu} aria-label="Tipp schließen">
          ✕
        </button>
      )}
    </div>
  );
}
