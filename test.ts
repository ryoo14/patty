import { assertEquals, assertMatch, assertNotEquals } from "@std/assert"
import { CommandBuilder } from "@david/dax"

function pattyTest(
  testName: string,
  fn: (tmpDir: string) => void | Promise<void>,
) {
  Deno.test(testName, async () => {
    const tmpDir = Deno.makeTempDirSync()
    try {
      Deno.mkdirSync(`${tmpDir}/patty`)
      await builder.command(`export PATTY_ROOT=${tmpDir}/patty`).exportEnv()
      await fn(tmpDir)
    } finally {
      Deno.removeSync(tmpDir, { recursive: true })
    }
  })
}

const builder = new CommandBuilder()

// help
pattyTest("help", async () => {
  assertMatch(
    await builder.command("deno run -A main.ts help").text(),
    /patty/,
  )
})

// root
pattyTest("root", async () => {
  assertMatch(
    await builder.command("deno run -A main.ts root").text(),
    /\/patty/,
  )
})

// get
async function runGet(tmpDir: string, remoteUrl: string, args: string[] = [remoteUrl]) {
  const git = builder.cwd(tmpDir)
  await git.command("git init -q -b main remote").spawn()
  await git.command("git -C remote -c user.name=Patty -c user.email=patty@example.invalid -c commit.gpgSign=false commit -qm fixture --allow-empty").spawn()
  await git.command("git -C remote branch test_branch").spawn()

  // Keep the CLI and git clone real, but redirect only the expected URL to the fixture.
  return await builder.env({
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: `url.${tmpDir}/remote.insteadOf`,
    GIT_CONFIG_VALUE_0: remoteUrl,
    GIT_ALLOW_PROTOCOL: "file",
  }).command(["deno", "run", "-A", "--preload=./tests/fixtures/github.ts", "main.ts", "get", "-q", ...args]).text()
}

pattyTest("getDefault", async (tmpDir) => {
  const lookup = await runGet(tmpDir, "https://github.com/ryoo14/patty")
  assertEquals(lookup, "")
  assertEquals(await builder.command("git -C $PATTY_ROOT/github.com/ryoo14/patty log -1 --format=%s").text(), "fixture")
})

pattyTest("getWithoutScheme", async (tmpDir) => {
  const lookup = await runGet(tmpDir, "https://github.com/ryoo14/test_repo", ["github.com/ryoo14/test_repo"])
  assertEquals(lookup, "")
  assertEquals(await builder.command("git -C $PATTY_ROOT/github.com/ryoo14/test_repo log -1 --format=%s").text(), "fixture")
})

pattyTest("getOnlyUserAndRepo", async (tmpDir) => {
  const lookup = await runGet(tmpDir, "https://github.com/ryoo14/test_repo", ["ryoo14/test_repo"])
  assertEquals(lookup, "https://api.github.com/repos/ryoo14/test_repo")
  assertEquals(await builder.command("git -C $PATTY_ROOT/github.com/ryoo14/test_repo log -1 --format=%s").text(), "fixture")
})

pattyTest("getSpecifiedBranch", async (tmpDir) => {
  const url = "https://github.com/ryoo14/test_repo"
  const lookup = await runGet(tmpDir, url, ["-b", "test_branch", url])
  assertEquals(lookup, "")
  const branches = await builder.command("git -C $PATTY_ROOT/github.com/ryoo14/test_repo branch").lines()
  assertEquals(branches.length, 1)
  assertEquals(branches[0], "* test_branch")
})

// create
pattyTest("create", async () => {
  await builder.command("deno run -A main.ts create create/testDir").spawn()
  assertEquals(
    await builder.command("ls $PATTY_ROOT/create").text(),
    "testDir",
  )
})

pattyTest("createAndGitInit", async () => {
  await builder.command("deno run -A main.ts create -g create/testDir2").spawn()
  assertMatch(
    await builder.command("ls -a $PATTY_ROOT/create/testDir2").text(),
    /\.git/,
  )
})

// list
pattyTest("shortList", async () => {
  await builder.command("deno run -A main.ts create create/testDir").spawn()
  const result = await builder.command("deno run -A main.ts list").text()
  assertEquals(result, "create/testDir")
})

pattyTest("fullList", async () => {
  await builder.command("deno run -A main.ts create create/testDir").spawn()
  const result = await builder.command("deno run -A main.ts list --full-path").text()
  assertMatch(result, /\/patty\/create\/testDir/)
})

pattyTest("depthList", async () => {
  await builder.command("deno run -A main.ts create create/hoge/fuga/depthTestDir").spawn()
  let result = await builder.command("deno run -A main.ts list").text()
  assertNotEquals(result, "create/hoge/fuga/depthTestDir")
  result = await builder.command("deno run -A main.ts list -d 5").text()
  assertEquals(result, "create/hoge/fuga/depthTestDir")
})
