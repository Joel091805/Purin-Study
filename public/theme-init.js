(function () {
  try {
    var meta = document.querySelector('meta[name="theme-color"]')
    if (window.localStorage.getItem('purinstudy.theme') === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark')
      if (meta) meta.setAttribute('content', '#191716')
    } else if (meta) {
      meta.setAttribute('content', '#F5EBD4')
    }
  } catch {
    // Ignore storage access errors in restricted webviews
  }
})()
