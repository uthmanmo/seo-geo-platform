# Components

React Aria Components provide keyboard behavior, labels, and dialog focus. Visual styles use the design tokens and logical CSS only.

| Component               | Do                                | Don't                                    |
| ----------------------- | --------------------------------- | ---------------------------------------- |
| Button                  | One primary action per view.      | Use the primary style for every action.  |
| IconButton              | Pass a text label.                | Use an icon with no name.                |
| Field / inputs          | Keep the label visible.           | Use placeholder text as the label.       |
| PasswordInput           | Show a strength meter as a hint.  | Claim the meter is a breach check.       |
| Dialog / Drawer         | Return focus on close.            | Trap the user without a dismiss control. |
| Menu / Select / Tabs    | Use the arrow keys.               | Rebuild keyboard behavior by hand.       |
| Toast / Alert           | Use a status or alert role.       | Rely on color alone.                     |
| ScoreRing / StatCard    | Show the number as text.          | Animate the only copy of the value.      |
| DataTable               | Keep a caption and a text header. | Sort by color.                           |
| EmptyState / ErrorState | Offer one next action.            | Leave a blank region.                    |

Gallery fixtures are English on purpose so axe can read them. Product screens must use the catalog. Arabic copy still needs native-speaker review.
