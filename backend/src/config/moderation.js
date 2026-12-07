const flaggedWords = [
  'idiota',
  'imbécil',
  'estúpido',
  'mierda',
  'puta',
  'http',
  'www.',
]

function isFlagged(comment) {
  const text = comment.toLowerCase()

  return flaggedWords.some(word => text.includes(word))
}

module.exports = {
  flaggedWords,
  isFlagged,
}