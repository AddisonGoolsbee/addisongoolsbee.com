# Credits: Motion Mapper

| Files | Source | Licence | Author | Changes |
|---|---|---|---|---|
| public/arcade-games/motion-mapper/index.html, js/game/** | https://github.com/AddisonGoolsbee/motion-mapper (commit 7a53098) | Addison's own | Addison Goolsbee | index.html: the polyfill.io line and the unused MathJax, math.js, quaternion.js and stats.js tags removed, lil-gui, numeric and three pointed at vendor/, Escape posts the arcade exit, reset posts the score |
| public/arcade-games/motion-mapper/js/utils/** | the CPSC 487/587 course framework inside the same repo | no licence stated | Danny Rakita (Yale) | none; utils_general.js, utils_transform_gizmo.js and setup_mathjax.js are not shipped because nothing loads them |
| public/arcade-games/motion-mapper/xarm7_robot_meshes/*.glb | the same repo (xArm7 meshes from the course framework) | no licence stated | course framework | normals dropped and vertices welded with glTF-Transform 4 (same triangles, flat shaded by GLTFLoader), 13.8 MB down to 2.7 MB |
| public/arcade-games/motion-mapper/vendor/three/** | three 0.160.0 (build/three.module.min.js and seven examples/jsm files), https://github.com/mrdoob/three.js | MIT, see vendor/three/LICENSE | three.js authors | none |
| public/arcade-games/motion-mapper/vendor/lil-gui.umd.min.js | lil-gui 0.19.1, https://github.com/georgealways/lil-gui | MIT, see vendor/LICENSE-lil-gui.md | George Michael Brower | none |
| public/arcade-games/motion-mapper/vendor/numeric-1.2.6.min.js | numeric 1.2.6, https://github.com/sloisel/numeric | MIT, see vendor/LICENSE-numeric.txt | Sébastien Loisel | none |

The licence files live beside the vendored code under public/ so they ship with it.
