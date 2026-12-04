import { BrowserHost } from "effect/ui/html"
import { Effect, Layer } from "effect"
import { KeyValueStore } from "effect/persistence"
import { ModuleProgress } from "./components/ModuleProgress.ts"
import { ExhaustiveSwitch } from "./exercises/ExhaustiveSwitch.ts"
import { Playground } from "./playground/Playground.ts"

const Platform = KeyValueStore.layerStorage(() => localStorage)

const mounts = {
  "module-progress": (el: HTMLElement, props: any) => BrowserHost.mount(ModuleProgress, props, el),
  "exercise/exhaustive-switch": (el: HTMLElement) => BrowserHost.mount(ExhaustiveSwitch, {}, el),
  "playground": (el: HTMLElement, props: any) => BrowserHost.mount(Playground, props, el)
} as const

export type MountName = keyof typeof mounts

for (const el of document.querySelectorAll<HTMLElement>("[data-ui]")) {
  const mount = mounts[el.dataset.ui as MountName]
  if (mount === undefined) {
    console.error(`[ui] unknown component "${el.dataset.ui}"`)
    continue
  }
  const props = JSON.parse(el.dataset.props ?? "{}")
  Layer.launch(mount(el, props).pipe(Layer.provide(Platform))).pipe(Effect.runFork)
}
