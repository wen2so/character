// E2E: login → start → action (choice) → verify narrative + options
const BASE = "http://localhost:3000";
const WORLD_ID = "451f3a0b-5f3f-416e-bcae-f9914dd4abf9";

async function login(code) {
  const res = await fetch(`${BASE}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  return res.json();
}

async function startGame(token) {
  const res = await fetch(`${BASE}/api/v1/game/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ templateId: WORLD_ID, pcName: "云逸", pcGender: "male" }),
  });
  return res.json();
}

async function action(token, instanceId, saveId, inputType, choiceId, freeText) {
  const res = await fetch(`${BASE}/api/v1/game/action`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ instanceId, saveId, inputType, choiceId, freeText }),
  });
  return { status: res.status, text: await res.text() };
}

async function main() {
  console.log("=== 1. Login ===");
  const loginRes = await login(`test-user-${Date.now()}`);
  const token = loginRes.token;
  console.log("login OK");

  console.log("\n=== 2. Start Game ===");
  const start = await startGame(token);
  console.log("instanceId:", start.instanceId);
  console.log("narrative len:", start.narrative?.length ?? 0);
  console.log("options:", start.options?.length ?? 0);
  if (start.options) start.options.slice(0, 3).forEach(o => console.log("  -", o.text?.slice(0, 40)));

  const instanceId = start.instanceId;
  const saveId = start.saveId;

  console.log("\n=== 3. Game Action (choice) ===");
  const choiceId = start.options?.find(o => o.id !== "custom")?.id;
  console.log("choosing:", choiceId);
  const act = await action(token, instanceId, saveId, "choice", choiceId, undefined);
  console.log("status:", act.status);
  console.log("body length:", act.text.length);
  console.log("body preview:", act.text.slice(0, 800));
}

main().catch((e) => {
  console.error("FATAL:", e.message);
  process.exit(1);
});
