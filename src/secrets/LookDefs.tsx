export default function LookDefs() {
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
      <filter id="look-facets" x="0" y="0" width="1" height="1">
        <feFlood x="5" y="5" width="2" height="2" />
        <feComposite width="12" height="12" />
        <feTile result="grid" />
        <feComposite in="SourceGraphic" in2="grid" operator="in" />
        <feMorphology operator="dilate" radius="6" />
      </filter>
      <filter id="look-sketch">
        <feColorMatrix type="saturate" values="0" result="grey" />
        <feConvolveMatrix in="grey" order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true" result="edges" />
        <feColorMatrix in="edges" type="matrix" values="0 0 0 0 0.66  0 0 0 0 0.94  0 0 0 0 0.87  2.4 2.4 2.4 0 -0.1" />
      </filter>
    </svg>
  );
}
