// Tooltip for the pallet under the pointer: destination, size (small 3 / big 4) and where it is.
import { Html } from "@react-three/drei";
import { DEST_COLORS, useStore } from "../state/store.js";
import { useT } from "../i18n/index.js";

export default function HoverTip() {
  const t = useT();
  const hv = useStore((s) => s.hover);
  const codes = useStore((s) => s.destCodes);
  if (!hv) return null;
  const code = codes[hv.d] ?? `D${hv.d + 1}`;
  return (
    <Html position={[hv.x, hv.y, hv.z]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div className="pallet-tip" style={{ "--dot": DEST_COLORS[hv.d % DEST_COLORS.length] }}>
        <strong>
          <span className="dot" aria-hidden="true" /> {code}
        </strong>
        <span>{hv.h === 4 ? t("hover.sizeBig") : t("hover.sizeSmall")}</span>
        {hv.info && <span className="muted">{hv.info}</span>}
        {hv.flag ? <span className="warn">{t("hover.blocking")}</span> : null}
      </div>
    </Html>
  );
}