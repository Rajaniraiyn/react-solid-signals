import assert from "node:assert/strict";
import { createResource } from "@rajaniraiyn/react-solid-signals/resource";

// This entry must run in a server process without client React APIs.
const data = createResource(async () => "server");
try {
  await data.ready;
  assert.deepEqual(data.getSnapshot(), { status: "success", value: "server" });
} finally {
  data.dispose();
}
