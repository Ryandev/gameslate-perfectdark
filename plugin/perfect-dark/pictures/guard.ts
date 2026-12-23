/** Stops with `message` unless `condition` holds (the sdk's own `guard` is newer than the sdk this
 * plugin is built on). */
export function guard(condition: boolean, message: string): asserts condition {
    if (!condition) throw new Error(message);
}
