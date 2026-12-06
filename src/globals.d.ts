declare module "*.module.css" {
    const classes: { [key: string]: string };
    export default classes;
}

declare const __APP_BASE_NAME__: string | undefined;
declare const __APP_EDITION__: "free" | "extended" | undefined;