// Preloaded only in the get CLI subprocess. Report the lookup so the test can verify it.
globalThis.fetch = (input) => {
  console.log(String(input))
  return Promise.resolve(new Response(null, { status: 200 }))
}
