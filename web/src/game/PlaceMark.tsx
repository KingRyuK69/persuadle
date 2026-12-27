import type { PlaceIcon } from "../adventure/placeInfo";

const SHAPES: Record<PlaceIcon, string> = {
  town: "M4 21V11l8-7 8 7v10h-5v-6H9v6Z",
  slime:
    "M3 18c0-8 4-13 9-13s9 5 9 13c-3 2-15 2-18 0Zm5-4a1.4 2 0 1 0 2.8 0A1.4 2 0 0 0 8 14Zm5.2 0a1.4 2 0 1 0 2.8 0 1.4 2 0 0 0-2.8 0Z",
  crystal: "M12 2l5 7-5 13L7 9Zm7 8 3 4-4 7-1-4ZM5 10l2 7-1 4-4-7Z",
  crown: "M3 19 2 7l6 4 4-8 4 8 6-4-1 12Z",
  lantern:
    "M9 3h6v3h2l1 13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L7 6h2Zm3 6c-2 3-2.6 4-2.6 5.4a2.6 2.6 0 0 0 5.2 0C14.600 13 14 12 12 9Z",
  horse: "M5 21c0-7 1-11 5-14L9 3l4 2c5 1 7 5 8 9l-3 2-4-3c0 3 2 5 2 8Z",
  stair: "M4 21V10a8 8 0 0 1 16 0v11h-3V10a5 5 0 0 0-10 0v11Zm4 0v-3h2.700v-3h2.700v-3H16v9Z",
  ring: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z",
};

export function PlaceMark({ icon, className }: { icon: PlaceIcon; className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="currentColor"
      fillRule="evenodd"
    >
      <path d={SHAPES[icon]} />
    </svg>
  );
}
