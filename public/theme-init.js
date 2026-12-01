(function () {
  try {
    if (window.localStorage.getItem('purinstudy.theme') === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark')
      var meta = document.querySelector('meta[name="theme-color"]')
      if (meta) meta.setAttribute('content', '#191716')
    }
  } catch {
    // Ignore storage access errors in restricted webviews
  }
})()
