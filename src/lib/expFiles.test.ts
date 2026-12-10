import { describe, expect, it } from 'vitest'
import { expFiles, filesField } from './expFiles'

const a = { path: 'a.jpg', name: 'a' }
const b = { path: 'b.jpg', name: 'b' }
describe('expFiles', () => {
  it('รุ่นเก่า (file เดียว) ยังอ่านได้', () => expect(expFiles({ file: a })).toEqual([a]))
  it('รุ่นใหม่ใช้ files', () => expect(expFiles({ file: a, files: [a, b] })).toEqual([a, b]))
  it('ไม่มีไฟล์', () => { expect(expFiles({})).toEqual([]); expect(expFiles(null)).toEqual([]) })
  it('filesField เก็บทั้ง files และ file แรก', () => { expect(filesField([a, b])).toEqual({ file: a, files: [a, b] }); expect(filesField([])).toEqual({}) })
})
