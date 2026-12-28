export const releaseNotes = [
  {
    code: 5,
    version: '1.4.0',
    features: [
      ['Task streaks', 'See how many days in a row you complete tasks.'],
      ['Activity charts', 'Review task completions over 7 or 30 days.'],
      ['Repeating tasks', 'Set tasks to repeat daily, weekly or monthly.'],
      ['Categories', 'Organize goals and tasks with built-in or custom categories.'],
      ['Daily alarm time', 'Choose when to receive reminders in Settings.'],
      ['Swipe navigation', 'Swipe left or right across a page to move between tabs.']
    ]
  }
]

export function unseenReleaseNotes() {
  const saved = localStorage.getItem('last-seen-release')
  if (saved === null) return releaseNotes.slice(-1)
  const code = Number(saved)
  return releaseNotes.filter(release => release.code > (Number.isFinite(code) ? code : 0))
}
