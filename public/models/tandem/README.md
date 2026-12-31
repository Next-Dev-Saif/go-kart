# Tandem racing models

The game builds the tandem chassis, wheels and controls in `src/game/kartModel.ts`.

## Skeletal crew

The Meera, Sarah, Daniel, Vikram and Marcus GLBs are optimized derivatives of the
[MakeHuman edition of Avatar Studio by Rohit Biradar](https://github.com/memoriesrohit/avatar-studio/tree/97c5e18e8b/models).
The [source credits](https://github.com/memoriesrohit/avatar-studio/blob/97c5e18e8b/README.md#credits-and-license)
identify the MakeHuman bodies, clothing, hair and skin assets as CC0.

The game files retain the source geometry, skin weights, inverse bind matrices,
mouth meshes, texture resolutions and ambient occlusion. Unused morph targets and
animation clips are excluded. Skin and clothes write opaque depth. The game
poses each skeleton directly and handles hair and eye transparency separately.

## Legacy assets

The unused chassis, wheel and oobi, oodi, ooli, oopi and oozi meshes derive from
[Car Kit 3.1 by Kenney](https://kenney.nl/assets/car-kit), CC0 1.0. See License.txt.
