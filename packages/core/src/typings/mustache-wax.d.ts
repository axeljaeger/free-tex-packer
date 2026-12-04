declare module '@jvitela/mustache-wax' {
    /** Adds pipe formatters (`{{ value | formatter:arg }}`) to the given mustache instance. */
    export default function wax(mustache: unknown): void;
}
