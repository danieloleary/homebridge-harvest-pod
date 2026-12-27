// Both views pass only validated charge or null. Zero is a measured level.
function drawBattery(gauge, percent, status) {
  gauge.hidden = percent === null
  gauge.dataset.status = status
  gauge.dataset.level = percent === null ? 'unknown'
    : percent < 20 ? 'red' : percent <= 50 ? 'amber' : 'green'
  gauge.style.setProperty('--fill', percent === null ? '0%' : `${percent}%`)
}
