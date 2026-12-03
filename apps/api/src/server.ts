import { server } from "./app.js";
import { env } from "./env.js";

server.listen(env.PORT, () => {
  console.log(`Deptrix API listening on port ${env.PORT}`);
});
