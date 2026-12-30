<script setup lang="ts">
const props = defineProps<{
  label: string
  value: number
  min: number
  max: number
  initial: number
  reverse?: boolean
  percent?: boolean
}>()
const emit = defineEmits<{ change: [value: number] }>()
function resize(next: number) {
  emit('change', Math.min(Math.max(Math.round(next), props.min), props.max))
}
function key(e: KeyboardEvent) {
  if (e.key === 'Home') resize(props.initial)
  else if (['ArrowRight', 'ArrowLeft'].includes(e.key))
    resize(
      props.value +
        (e.key === 'ArrowRight' ? 1 : -1) * (props.reverse ? -1 : 1) * (props.percent ? 2 : 12),
    )
  else return
  e.preventDefault()
}
function start(event: PointerEvent) {
  const h = event.currentTarget as HTMLElement
  const vertical = props.percent && h.clientWidth > h.clientHeight
  const vx = vertical ? event.clientY : event.clientX,
    initial = props.value
  const size = vertical ? h.parentElement?.clientHeight : h.parentElement?.clientWidth
  const scale = props.percent ? 100 / (size || 1) : 1
  h.setPointerCapture(event.pointerId)
  h.onpointermove = (e) =>
    resize(initial + ((vertical ? e.clientY : e.clientX) - vx) * scale * (props.reverse ? -1 : 1))
  h.onlostpointercapture = () => {
    h.onpointermove = null
  }
}
</script>
<template>
  <div
    class="divider"
    tabindex="0"
    role="separator"
    aria-orientation="vertical"
    :aria-label="label"
    :aria-valuenow="value"
    :aria-valuemin="min"
    :aria-valuemax="max"
    @keydown="key"
    @pointerdown.prevent="start"
    @dblclick="resize(initial)"
  />
</template>
