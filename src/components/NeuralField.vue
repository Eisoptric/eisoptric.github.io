<script setup lang="ts">
// The home page's drawing: a small network, every connection a hairline, with a few circuits lit in vermilion and
// signals travelling along them. The layout is fixed (no randomness), so the prerendered SVG matches the browser's.

const W = 440
const H = 440
const LAYERS = [4, 6, 6, 5, 2]
const PAD_X = 36
const PAD_Y = 52

type Node = { x: number; y: number; layer: number; index: number }

const layers: Node[][] = LAYERS.map((count, layer) => {
  const x = PAD_X + (layer * (W - 2 * PAD_X)) / (LAYERS.length - 1)
  const span = H - 2 * PAD_Y
  // Narrower layers sit centred, so the drawing reads as a lens rather than a grid.
  const height = span * (0.45 + 0.55 * (count / Math.max(...LAYERS)))
  const top = (H - height) / 2
  return Array.from({ length: count }, (_, index) => ({
    x,
    y: count === 1 ? H / 2 : top + (index * height) / (count - 1),
    layer,
    index,
  }))
})

const nodes = layers.flat()

const edges: [Node, Node][] = []
for (let l = 0; l < layers.length - 1; l++) {
  for (const a of layers[l]) for (const b of layers[l + 1]) edges.push([a, b])
}

// Circuits: one node per layer, chosen by hand so they cross and share a node, the way features do.
const CIRCUITS = [
  [1, 2, 1, 1, 0],
  [3, 4, 3, 2, 1],
  [0, 1, 3, 2, 1],
]

const circuits = CIRCUITS.map((path) => path.map((index, layer) => layers[layer][index]))

function d(points: Node[]) {
  return points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
}

const lit = new Set(circuits.flat())
</script>

<template>
  <svg class="neural-field" :viewBox="`0 0 ${W} ${H}`" role="img" aria-hidden="true" focusable="false">
    <g class="nf-edges">
      <line v-for="(e, i) in edges" :key="i" :x1="e[0].x" :y1="e[0].y" :x2="e[1].x" :y2="e[1].y" />
    </g>
    <g class="nf-circuits">
      <path v-for="(c, i) in circuits" :key="`c${i}`" class="nf-circuit" :d="d(c)" pathLength="100" />
      <path
        v-for="(c, i) in circuits"
        :key="`s${i}`"
        class="nf-signal"
        :style="{ '--i': i }"
        :d="d(c)"
        pathLength="100"
      />
    </g>
    <g class="nf-nodes">
      <circle
        v-for="n in nodes"
        :key="`${n.layer}-${n.index}`"
        :class="{ lit: lit.has(n) }"
        :style="{ '--l': n.layer }"
        :cx="n.x"
        :cy="n.y"
        r="6"
      />
    </g>
  </svg>
</template>
