import { expect, test } from "bun:test"
import { dispatch } from "./dispatch.ts"
import type { Dispatch } from "./dispatch.ts"
import { checkDispatch } from "./main.ts"

const skipsLast: Dispatch = async (notifiers, job) => dispatch(notifiers.slice(0, -1), job)

const stopsOnFailure: Dispatch = async (notifiers, job) => {
  let failed = 0
  for (const notifier of notifiers) {
    try {
      await notifier.send(`${job.kind} ${job.id}`)
    } catch {
      return failed + 1
    }
  }
  return failed
}

const wrongText: Dispatch = async (notifiers, job) => {
  let failed = 0
  for (const notifier of notifiers) {
    try {
      await notifier.send(job.id)
    } catch {
      failed++
    }
  }
  return failed
}

const reversed: Dispatch = async (notifiers, job) => dispatch([...notifiers].reverse(), job)

const sendsTwice: Dispatch = async (notifiers, job) => {
  await dispatch(notifiers, job)
  return dispatch(notifiers, job)
}

test("the real dispatch passes the check", async () => {
  await checkDispatch(dispatch)
})

test("catches a dispatch that skips the last notifier", async () => {
  await expect(checkDispatch(skipsLast)).rejects.toThrow()
})

test("catches a dispatch that stops at the first failure", async () => {
  await expect(checkDispatch(stopsOnFailure)).rejects.toThrow()
})

test("catches a dispatch that sends the wrong text", async () => {
  await expect(checkDispatch(wrongText)).rejects.toThrow()
})

test("catches a dispatch that calls the notifiers in reverse", async () => {
  await expect(checkDispatch(reversed)).rejects.toThrow()
})

test("catches a dispatch that sends everything twice", async () => {
  await expect(checkDispatch(sendsTwice)).rejects.toThrow()
})
