// Share isolated migrations and the optional compiled-server path.
process.env.PORT ||= "3104";
await import("./e2e-server.mjs");
