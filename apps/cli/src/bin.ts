#!/usr/bin/env bun
import { runPlsmCli } from "./cli.ts"

const exitCode = await runPlsmCli(Bun.argv.slice(2))
if (exitCode !== 0) {
  process.exit(exitCode)
}
