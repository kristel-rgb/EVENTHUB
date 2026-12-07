function normalizeSearchText(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')
}

module.exports = normalizeSearchText
