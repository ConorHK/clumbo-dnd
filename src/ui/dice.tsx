interface Shape {
  outline: string;
  facets: string;
  textY: number;
}

const SHAPES: Record<number, Shape> = {
  4: {
    outline: "M12 2.5 22 20.5H2z",
    facets: "M12 2.5v12M2 20.5l10-6 10 6",
    textY: 15.5,
  },
  6: {
    outline: "M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z",
    facets: "",
    textY: 12.5,
  },
  8: {
    outline: "M12 2 21 12 12 22 3 12z",
    facets: "M3 12h18",
    textY: 12.5,
  },
  10: {
    outline: "M12 1.5 22 8.5 12 22.5 2 8.5z",
    facets: "M2 8.5 7 12l5-2 5 2 5-3.5M12 10V1.5M7 12l5 10.5M17 12l-5 10.5",
    textY: 10,
  },
  12: {
    outline: "M12 2 21.5 8.9 17.9 20.1H6.1L2.5 8.9z",
    facets: "M12 7l4.8 3.5-1.8 5.6H9l-1.8-5.6zM12 2v5M21.5 8.9l-4.7 1.6M17.9 20.1 15 16.1M6.1 20.1 9 16.1M2.5 8.9l4.7 1.6",
    textY: 12.5,
  },
  20: {
    outline: "M12 2 21 7v10l-9 5-9-5V7z",
    facets: "M12 8 7 16h10zM12 2v6M3 7l4 9M21 7l-4 9M3 17l4-1M21 17l-4-1M12 22l-5-6M12 22l5-6",
    textY: 13,
  },
};

const shapeFor = (sides: number) => SHAPES[sides] ?? (sides === 100 ? SHAPES[10]! : SHAPES[20]!);

export function Die({ sides = 20, value, className = "" }: { sides?: number; value?: number; className?: string }) {
  const s = shapeFor(sides);
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden={value === undefined}
      aria-label={value === undefined ? undefined : `d${sides} rolled ${value}`}
      className={`inline-block shrink-0 ${className.includes("size-") ? "" : "size-4 lg:size-[18px]"} ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    >
      <path d={s.outline} fill="currentColor" fillOpacity={value === undefined ? 0.12 : 0.16} />
      {value === undefined ? (
        s.facets && <path d={s.facets} strokeOpacity={0.7} />
      ) : (
        <text
          x="12"
          y={s.textY}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={value >= 10 ? 8 : 9.5}
          fontWeight="700"
          fill="currentColor"
          stroke="none"
        >
          {value}
        </text>
      )}
    </svg>
  );
}
