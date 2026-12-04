import { expect } from "bun:test"

export const check = (id: string): void => {
  expect(id).toBeValidJobId()
  expect(id).not.toBeValidJobId()
  expect({ id }).toEqual({ id: expect.toBeValidJobId() })
}

// @ts-expect-error: the matcher takes no arguments
export const extra = (id: string): void => expect(id).toBeValidJobId("job")

// @ts-expect-error: toBeValidJobID (capital D) is a typo, not a registered matcher
export const typo = (id: string): void => expect(id).toBeValidJobID()
