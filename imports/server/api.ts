import express from "express";
import authenticator from "./api/authenticator";
import hunts from "./api/resources/hunts";
import users from "./api/resources/users";
import forkPublicApi from "./fork/api";

const api = express();

// The fork's keyless routes, ahead of the authenticator
api.use(forkPublicApi);
api.use(authenticator);
api.use("/users", users);
api.use("/hunts", hunts);

export default api;
