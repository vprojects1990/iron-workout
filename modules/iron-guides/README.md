# Upper workout guides

The native view loads a single offline demonstration on demand on iOS 18+.
The app maps exercise identifiers to illustrative variants in utils/upperGuides.ts.
The custom lat row is matched by name to avoid shipping private workout identifiers.

Swift player and data from https://github.com/cihataykas/talktofit-3d-exercises at 8fc05f3660be8f147a9da154aa6e653af374ee83.
The four upstream Swift files have iOS availability annotations and a playback rate multiplier.
The app bundles only the selected male clips and their shared dependencies.
Both MIT notices ship in IronGuidesData (LICENSE and data/equipment/gym3d-LICENSE.txt).
Run pod install in ios after adding the module or changing its resources.
