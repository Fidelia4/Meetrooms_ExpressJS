const path = require('path')

const originalLog = console.log

console.log = function (...args) {
  const stack = new Error().stack
  const callerLine = stack.split('\n')[2] || ''
  const match = callerLine.match(/\((.*):(\d+):\d+\)/)

  if (match) {
    const filePath = match[1]
    const lineNumber = match[2]
    const fileName = path.basename(filePath)
    originalLog(`[${fileName}:${lineNumber}]`, ...args)
  } else {
    originalLog(...args)
  }
}