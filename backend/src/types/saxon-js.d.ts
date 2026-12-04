// Minimal typings for the parts of SaxonJS the ANAF validator uses (the package ships none).
declare module "saxon-js" {
  const SaxonJS: {
    transform(
      options: { stylesheetText?: string; stylesheetInternal?: unknown; sourceText: string; destination: "document" | "serialized" },
      mode: "sync",
    ): { principalResult: unknown };
    XPath: {
      evaluate(expression: string, context: unknown, options?: Record<string, unknown>): unknown;
    };
  };
  export default SaxonJS;
}
