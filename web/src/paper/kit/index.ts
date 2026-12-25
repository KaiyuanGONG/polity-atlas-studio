/* 公用零件的总出口。国家文件要的东西都从这里拿。 */
export * from "./kit";
export * from "./buildings";
export * from "./seats";
export * from "./people";
export * from "./things";
export * from "./ground";
export * as paint from "./paint";
export { PT, INK, COAT, HAIR } from "./paint";
export { HEAD, TEXT, NUM, font, line, fit, loadFonts } from "./type";
export { type Mat, type V2, type V3, D2R, I, RX, RY, RZ, S, S3, T, clamp, damp, easeBack, easeIn, easeInOut, easeOut, inv, lerp, lerp3, mul, rng, smooth } from "../engine/math";
export { type Paint, type Solid, R4, arcP, archP, ball, box, card, circ, frame, gable, hip, ink, moved, ngon, pipe, prism, rod, sector, shed, skin } from "../engine/geom";
export { Node } from "../engine/scene";
export { type Palette, type PaperName, PAPERS, palette } from "../engine/tone";
