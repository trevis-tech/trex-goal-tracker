export const defaultCategories = ['Personal', 'Business', 'Finance', 'Health', 'Education', 'Career']

export function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function shiftDate(key, days) {
  const date = new Date(`${key}T12:00:00`)
  date.setDate(date.getDate() + days)
  return localDateKey(date)
}

export function nextOccurrence(task) {
  const key = task.deadline || localDateKey()
  let deadline
  if (task.repeat === 'monthly') {
    const date = new Date(`${key}T12:00:00`)
    const anchor = task.repeatAnchorDay || date.getDate()
    const next = new Date(date.getFullYear(), date.getMonth() + 1, 1, 12)
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
    next.setDate(Math.min(anchor, lastDay))
    deadline = localDateKey(next)
  } else {
    deadline = shiftDate(key, task.repeat === 'weekly' ? 7 : 1)
  }
  return {
    ...task,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    previousId: task.id,
    deadline,
    completed: false
  }
}

export function activitySummary(events, today = localDateKey(), days = 7) {
  const counts = new Map()
  for (const event of events) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(event.date)) counts.set(event.date, (counts.get(event.date) || 0) + 1)
  }
  let cursor = counts.has(today) ? today : shiftDate(today, -1)
  let streak = 0
  while (counts.has(cursor)) {
    streak++
    cursor = shiftDate(cursor, -1)
  }
  let best = 0
  let run = 0
  let previous = ''
  for (const date of [...counts.keys()].sort()) {
    run = previous && shiftDate(previous, 1) === date ? run + 1 : 1
    best = Math.max(best, run)
    previous = date
  }
  const chart = Array.from({ length: days }, (_, index) => {
    const date = shiftDate(today, index - days + 1)
    return { date, count: counts.get(date) || 0 }
  })
  return { streak, best, chart }
}
