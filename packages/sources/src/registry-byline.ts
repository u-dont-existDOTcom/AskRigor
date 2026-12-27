/** The registry's first listed author and publication year, not a guess from display text.
 * Internal sidecars retain only these values; resolver results keep their existing public shape.
 */
export interface RegistryByline {
  family?: string;
  group?: true;
  more?: boolean;
  year?: string;
}
