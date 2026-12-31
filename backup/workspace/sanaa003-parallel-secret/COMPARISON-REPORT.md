# SANAA-003 parallel local capsule edit — comparison report

Secret parallel work ordered by the owner in the main chat. Nothing was
posted to Pachat and nothing was pushed to GitHub. For later comparison
against Instinct's version after his work is reviewed.

## Files
- Original (untouched): `sanaa-003-character-second-gear-variant.glb`
  SHA-256 `e5466754b8e840d4c251cacc6664218ff5566c20dc4c0924754a953dc2d0dfbc`
- Modified copy: `sanaa-003-character-second-gear-variant-capsule035.glb`
  SHA-256 `2f45e02b27cc7dc5785ec8c9a85c3038737655c1987bdc2501ce7f4b225ceb91`
- Source package: `SANAA-003-character-files.zip` (Pachat #965)
  SHA-256 `3dd8482d7b517f2c6a0dbd248438a96258b6eee57f7835136e9066a53775c1ac`
- Script: `modify_glb.py`; machine-readable numbers: `measurement-report.json`

## Method
Radial smooth compression restricted to the waist band (y-fraction
0.38–0.66 of height, full weight 0.42–0.62) and to vertices whose
horizontal radius at 1.75 m character height exceeds a 0.30 m knee:
r' = 0.30 + (r − 0.30)·s, with s chosen so the previous maximum lands
at 0.348 m. Vertices outside the waist band are byte-identical in
position. Normals recomputed from triangles (one triangle-unused
vertex keeps its original normal); tangents re-orthogonalised against
the new normals, handedness preserved. Indices, UVs, materials and
textures unchanged.

## Measurements (from mesh vertices, axis = origin, scale ×1.7534246575)
- Vertices 3,615; triangles 4,820; raw height 0.998046875.
- Max horizontal radius before: **0.403449 m**; vertices over 0.35: **235**.
- Max horizontal radius after: **0.348000 m**; vertices over 0.35: **0**.
- Vertices changed: **471** (all within y-fraction 0.429–0.659).
- Max displacement 0.0554 m; mean displacement of changed vertices 0.0274 m.

## Structural validation (independent re-parse of the modified file)
- GLB header/length consistent; indices identical to original, in range.
- No NaN in positions or normals; no zero normals; normal lengths ≈1.
- POSITION accessor min/max match the data.
- No flipped triangles (min face-normal dot before/after = 0.910);
  no degenerate triangles before or after.
- Triangle area ratio after/before: min 0.411, 1st percentile 0.465,
  median 1.0 — compression is confined to belt/jambiya triangles.
- Khronos validator not available in this environment; structural
  checks above are the substitute, stated plainly.

## Distortion note
No triangle flips or degeneracies. The protrusion is compressed
radially by up to 5.5 cm at the extreme vertex, so belt/jambiya depth
is visibly reduced front and back; whether that reads as acceptable
tightening or as flattening is a visual judgement for the comparison
round — no visual render was produced in this secret pass.
