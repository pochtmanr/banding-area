// Proposal copy shared by the on-screen panels and the print report.

const RULE_KEYS = ["pairFirst", "clearEnd", "first3Room2", "oneLinePerDest", "shareLineEnds", "quietRoom1"];

export function rules(t) {
  return RULE_KEYS.map((k) => ({
    title: t(`rules.${k}.title`),
    text: t(`rules.${k}.text`),
  }));
}

export function fbNote(t) {
  return t("story.fbNote");
}

export function toConfirm(dims, t) {
  const face = dims.orientation === "long" ? t("confirm.faceLong") : t("confirm.faceShort");
  return [
    { title: t("confirm.roomDepth.title"), text: t("confirm.roomDepth.text", { depth: dims.depth }) },
    { title: t("confirm.orientation.title"), text: t("confirm.orientation.text", { face }) },
    { title: t("confirm.aisle.title"), text: t("confirm.aisle.text", { aisle: dims.aisle }) },
    { title: t("confirm.decant.title"), text: t("confirm.decant.text", { gap: dims.decantGapPallets }) },
    { title: t("confirm.doubleArrivals.title"), text: t("confirm.doubleArrivals.text") },
    { title: t("confirm.arrivalRate.title"), text: t("confirm.arrivalRate.text") },
    { title: t("confirm.fixed.title"), text: t("confirm.fixed.text") },
  ];
}