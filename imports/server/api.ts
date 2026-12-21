import express from "express";
import authenticator from "./api/authenticator";
import hunts from "./api/resources/hunts";
import users from "./api/resources/users";
import forkHunts from "./fork/api/hunts";
import forkPublicApi from "./fork/api/public";

const api = express();

// The fork's keyless routes, ahead of the authenticator
api.use(forkPublicApi);
api.use(authenticator);
// The fork's routes ahead of upstream's, which they don't overlap
api.use("/hunts", forkHunts);
api.use("/users", users);
api.use("/hunts", hunts);

export default api;
