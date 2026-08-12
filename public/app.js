const fileInput = document.getElementById('file-input')
const cameraBtn = document.getElementById('camera-btn')
const camera = document.getElementById('camera')
const preview = document.getElementById('preview')
const identifyBtn = document.getElementById('identify-btn')
const statusEl = document.getElementById('status')
const organSelect = document.getElementById('organ')
const resultsSection = document.getElementById('results')
const resultsList = document.getElementById('results-list')

let currentFile = null
let stream = null

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0]
  if (!file) return
  stopCamera()
  currentFile = file
  preview.src = URL.createObjectURL(file)
  preview.hidden = false
  identifyBtn.disabled = false
})

cameraBtn.addEventListener('click', async () => {
  if (stream) {
    stopCamera()
    return
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } })
    camera.srcObject = stream
    camera.hidden = false
    cameraBtn.textContent = '⏹️ Stop camera'
  } catch {
    setStatus('Camera not available.', true)
  }
})

camera.addEventListener('click', () => {
  if (!stream) return
  const canvas = document.createElement('canvas')
  canvas.width = camera.videoWidth
  canvas.height = camera.videoHeight
  canvas.getContext('2d').drawImage(camera, 0, 0)
  canvas.toBlob((blob) => {
    currentFile = blob
    preview.src = canvas.toDataURL()
    preview.hidden = false
    identifyBtn.disabled = false
    stopCamera()
  }, 'image/jpeg', 0.9)
})

identifyBtn.addEventListener('click', async () => {
  if (!currentFile) return
  setStatus('Identifying… please wait.')
  identifyBtn.disabled = true

  const form = new FormData()
  form.append('image', currentFile)
  form.append('organ', organSelect.value)

  try {
    const res = await fetch('/api/identify', { method: 'POST', body: form })
    const data = await res.json()
    if (!res.ok) {
      setStatus(data.error || 'Identification failed.', true)
      return
    }
    renderResults(data.results || [])
    setStatus('')
  } catch {
    setStatus('Network error. Try again.', true)
  } finally {
    identifyBtn.disabled = false
  }
})

function renderResults(results) {
  if (results.length === 0) {
    setStatus('No match found.', true)
    resultsSection.hidden = true
    return
  }
  resultsSection.hidden = false
  resultsList.innerHTML = results.map((r) => {
    const sp = r.species || {}
    const img = (sp.images && sp.images[0] && sp.images[0].url) || ''
    const common = (sp.commonNames && sp.commonNames[0]) || 'Unknown'
    const score = Math.round(r.score * 100)
    return `
      <div class="result-item">
        ${img ? `<img src="${img}" alt="" />` : ''}
        <div class="info">
          <div class="score">${score}% match</div>
          <h3>${escapeHtml(sp.scientificNameWithoutAuthor || 'Unknown')}</h3>
          <div class="names">${escapeHtml(common)}</div>
          <div class="family">${escapeHtml(sp.family?.scientificNameWithoutAuthor || '')}</div>
        </div>
      </div>`
  }).join('')
}

function stopCamera() {
  if (stream) {
    stream.getTracks().forEach((t) => t.stop())
    stream = null
  }
  camera.hidden = true
  cameraBtn.textContent = '📷 Take photo'
}

function setStatus(msg, isError) {
  statusEl.textContent = msg
  statusEl.classList.toggle('error', !!isError)
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]))
}
