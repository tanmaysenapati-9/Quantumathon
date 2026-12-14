(() => {
  const el = id => document.getElementById(id)
  const canvas = el('sky')
  const context = canvas.getContext('2d')
  const progress = el('progress')
  let cue, animation

  function draw() {
    const width = canvas.clientWidth, height = canvas.clientHeight
    const density = Math.min(window.devicePixelRatio || 1, 2)
    if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
      canvas.width = Math.round(width * density)
      canvas.height = Math.round(height * density)
    }
    context.setTransform(density, 0, 0, density, 0, 0)
    context.clearRect(0, 0, width, height)
    const scale = Math.min(width, height - 22) / 96
    const x = v => width / 2 + (v - 50) * scale
    const y = v => (height - 12) / 2 + (v - 50) * scale
    const t = progress.valueAsNumber / 100
    for (const {from, to} of cue.assignments) {
      context.strokeStyle = '#92bcad85'
      context.beginPath()
      context.moveTo(x(from[0]), y(from[1]))
      context.lineTo(x(to[0]), y(to[1]))
      context.stroke()
      context.beginPath()
      context.arc(x(to[0]), y(to[1]), 4, 0, 2 * Math.PI)
      context.stroke()
    }
    for (const {from, to} of cue.assignments) {
      const dx = x(from[0] + (to[0] - from[0]) * t)
      const dy = y(from[1] + (to[1] - from[1]) * t)
      context.beginPath()
      context.fillStyle = '#a6f67520'
      context.arc(dx, dy, 8, 0, 2 * Math.PI)
      context.fill()
      context.beginPath()
      context.fillStyle = '#d2ff8a'
      context.arc(dx, dy, 3.2, 0, 2 * Math.PI)
      context.fill()
    }
    el('percent').textContent = progress.value + '%'
  }

  function pause() {
    cancelAnimationFrame(animation)
    animation = null
    el('play').textContent = 'Play transition'
  }

  function solveTransition() {
    pause()
    const from = el('from').value, to = el('to').value
    const count = el('count').valueAsNumber
    cue = createShowPlan([formationPresets[from], formationPresets[to]], count, 2).cues[1]
    el('n').textContent = count
    el('pair').textContent = from + ' → ' + to
    el('travel').textContent = cue.distance.toFixed(1) + ' units'
    el('gap').textContent = cue.minimumCenterSpacing.toFixed(2) + ' units'
    el('planner').href = 'show.html?' + new URLSearchParams({from, to, count})
    progress.value = 100
    draw()
  }

  el('play').onclick = () => {
    if (animation != null) { pause(); return }
    if (progress.valueAsNumber === 100) progress.value = 0
    const start = performance.now() - progress.valueAsNumber * 36
    el('play').textContent = 'Pause'
    function frame(now) {
      progress.value = Math.min(100, (now - start) / 36)
      draw()
      if (progress.valueAsNumber === 100) pause()
      else animation = requestAnimationFrame(frame)
    }
    animation = requestAnimationFrame(frame)
  }
  progress.oninput = () => { pause(); draw() }
  for (const key of ['from','to','count']) el(key).oninput = solveTransition
  solveTransition()
  new ResizeObserver(draw).observe(canvas)
})()
