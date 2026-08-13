function lightLabel(lux) {
  if (lux >= 30000) return 'Plein soleil'
  if (lux >= 10000) return 'Lumière vive'
  if (lux >= 3000) return 'Lumière indirecte'
  return 'Ombre / faible lumière'
}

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
    cameraBtn.textContent = '⏹️ Arrêter la caméra'
  } catch {
    setStatus('Caméra indisponible.', true)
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
  setStatus('Identification en cours… veuillez patienter.')
  identifyBtn.disabled = true

  const form = new FormData()
  form.append('image', currentFile)
  form.append('organ', organSelect.value)

  try {
    const res = await fetch('/api/identify', { method: 'POST', body: form })
    const data = await res.json()
    if (!res.ok) {
      setStatus(data.error || 'Identification échouée.', true)
      return
    }
    renderResults(data.results || [])
    setStatus('')
  } catch {
    setStatus('Erreur réseau. Réessayez.', true)
  } finally {
    identifyBtn.disabled = false
  }
})

function renderResults(results) {
  if (results.length === 0) {
    setStatus('Aucune correspondance trouvée.', true)
    resultsSection.hidden = true
    return
  }
  resultsSection.hidden = false
  resultsList.innerHTML = results.map((r) => {
    const sp = r.species || {}
    const img = (sp.images && sp.images[0] && sp.images[0].url) || ''
    const common = (sp.commonNames && sp.commonNames[0]) || sp.scientificNameWithoutAuthor || 'Inconnu'
    const allCommon = (sp.commonNames || []).join(', ')
    const score = Math.round(r.score * 100)
    const family = sp.family?.scientificNameWithoutAuthor || ''
    const familyFr = FAMILIES_FR[family] || family
    const sci = sp.scientificNameWithoutAuthor || ''
    return `
      <div class="result-item">
        ${img ? `<img src="${img}" alt="" />` : ''}
        <div class="info">
          <div class="score">${score}% de correspondance</div>
          <h3>${escapeHtml(common)}</h3>
          <div class="names">${escapeHtml(sci || 'Inconnu')}</div>
          ${allCommon && allCommon !== common ? `<div class="family">${escapeHtml(allCommon)}</div>` : ''}
          ${family ? `<div class="family">Famille : ${escapeHtml(familyFr)}</div>` : ''}
          ${sci ? `<button class="btn small care-btn" type="button" data-name="${escapeHtml(sci)}" data-common="${escapeHtml(common)}">🪴 Conseils d'entretien</button>` : ''}
          <div class="care-content" hidden></div>
        </div>
      </div>`
  }).join('')
}

resultsList.addEventListener('click', async (e) => {
  const btn = e.target.closest('.care-btn')
  if (!btn) return
  const div = btn.nextElementSibling
  if (!div.hidden) {
    div.hidden = true
    div.innerHTML = ''
    btn.textContent = "🪴 Conseils d'entretien"
    return
  }
  div.hidden = false
  div.innerHTML = '<p class="muted">Chargement…</p>'
  btn.disabled = true
  try {
    const res = await fetch(`/api/care?name=${encodeURIComponent(btn.dataset.name)}&common=${encodeURIComponent(btn.dataset.common || '')}`)
    const data = await res.json()
    if (data.error) {
      div.innerHTML = `<p class="muted">${escapeHtml(data.error)}</p>`
    } else if (!data.care) {
      div.innerHTML = '<p class="muted">Plante non trouvée dans la base Open Plantbook.</p>'
    } else {
      div.innerHTML = renderCare(data.care)
      if (data.approximate) {
        div.innerHTML += '<p class="muted note">⚠️ Espèce exacte absente de la base : données du genre pour information.</p>'
      }
    }
  } catch {
    div.innerHTML = '<p class="muted">Erreur réseau.</p>'
  } finally {
    btn.disabled = false
  }
})

function renderCare(care) {
  const rows = []
  const tr = (label, value) => `<div class="care-row"><span class="care-label">${label}</span><span>${value}</span></div>`
  const range = (r, suffix) => (r && r.min != null && r.max != null) ? `${r.min}–${r.max} ${suffix}` : ''

  const temp = range(care.temp, '°C')
  if (temp) rows.push(tr('Température', temp))
  if (care.light && care.light.max != null) {
    const lux = Math.round(care.light.max)
    rows.push(tr('Lumière', `${lightLabel(lux)} (max ${lux} lx)`))
  }
  const humidity = range(care.humidity, '%')
  if (humidity) rows.push(tr('Humidité de l\'air', humidity))
  const soil = range(care.soil_moisture, '%')
  if (soil) rows.push(tr('Humidité du sol', soil))
  const ec = range(care.soil_ec, 'µS/cm')
  if (ec) rows.push(tr('Sol (conductivité)', ec))
  if (care.origin) rows.push(tr('Origine', escapeHtml(care.origin)))
  if (care.category) rows.push(tr('Type', escapeHtml(care.category)))

  return rows.join('') || '<p class="muted">Aucune information disponible.</p>'
}

function stopCamera() {
  if (stream) {
    stream.getTracks().forEach((t) => t.stop())
    stream = null
  }
  camera.hidden = true
  cameraBtn.textContent = '📷 Prendre une photo'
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
