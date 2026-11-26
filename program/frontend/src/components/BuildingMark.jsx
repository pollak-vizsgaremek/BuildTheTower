export default function BuildingMark({ className = "" }) {
  return (
    <svg
      className={`building-mark ${className}`}
      viewBox="0 0 80 68"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M5 10 29 2v62H5V10Zm29-8 24 8v54H34V2Zm29 15 14 5v15H63V17ZM63 42h14v9H63zM63 56h14v8H63z" />
      <path
        d="m11 16 11-4v7l-11 3zm0 14 11-3v7l-11 3zm0 14 11-2v7l-11 2zm0 13 11-1v5H11zm29-44 12 4v7l-12-3zm0 16 12 3v7l-12-2zm0 16 12 2v7l-12-1z"
        fill="white"
      />
    </svg>
  );
}
