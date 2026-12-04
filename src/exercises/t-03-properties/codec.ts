export interface Job {
  readonly id: string
  readonly kind: "email" | "sms" | "push"
  readonly payload: string
  readonly attempt: number
}

export interface Codec {
  encode(job: Job): string
  decode(text: string): Job
}

export const codec: Codec = {
  encode: (job) => JSON.stringify(job),
  decode: (text) => JSON.parse(text) as Job,
}
