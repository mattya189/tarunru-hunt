const buildSelector='meta[name="game-build"]'

let checking=false

export async function checkForAppUpdate(atTitle:()=>boolean) {
  if(!import.meta.env.PROD || checking || document.hidden || !atTitle()) return
  const installed=matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone
  if(!installed) return

  const currentBuild=document.querySelector<HTMLMetaElement>(buildSelector)?.content
  if(!currentBuild) return
  const home=new URL('./',location.href)

  checking=true
  try {
    const response=await fetch(home,{cache:'no-store',signal:AbortSignal.timeout(5000)})
    if(!response.ok) return
    const html=new DOMParser().parseFromString(await response.text(),'text/html')
    const latestBuild=html.querySelector<HTMLMetaElement>(buildSelector)?.content
    if(!latestBuild || latestBuild===currentBuild || document.hidden || !atTitle()) return
    // A fresh URL bypasses any cached HTML from the previous build.
    home.searchParams.set('build',latestBuild)
    if(home.href!==location.href) location.replace(home.href)
  } catch {
    // A failed update check leaves the current session playable.
  } finally {
    checking=false
  }
}
