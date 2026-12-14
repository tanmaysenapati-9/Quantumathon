# Q-Swarm X

**Quantum Learn-a-thon 2026 | Hybrid Quantum-Classical Computing**

Q-Swarm X is a project where we explore how drones can be assigned positions when a formation changes. For example, if a drone formation changes from a circle to a star, the system works out which drone should move to which position. It then shows the movement and calculates the total travel distance and the minimum spacing between drones.

We also built a few related simulations for warehouse robots, factory scheduling and QAOA.

## Running the Project

You don't need to install anything to try the website.

1. Download or clone this repository.
2. If you downloaded the ZIP, extract it first.
3. Open the `Q-Swarm-X-Final` folder.
4. Open `index.html` in Chrome or another modern browser.
5. Click **Play transition** to see the default circle-to-star formation change.

Keep the project files in the same folder structure. The HTML pages use the CSS, JavaScript and model files included with the project.

## Project Pages

| Page | Description |
|---|---|
| `index.html` – Formation Studio | Shows drone formations and their movement when changing from one shape to another. You can try different shapes and fleet sizes. |
| `show.html` – Drone Show Planner | Lets you draw your own formations, set planning limits and solve a drone show. You can also play the planned show and download its plan as JSON. |
| `fleet.html` – Fleet Simulator | Simulates warehouse robots doing jobs. You can test route planning, aisle reservations and what happens if a robot fails. |
| `factory.html` – Factory Twin | Shows a 3D factory layout. You can edit jobs and deadlines and compare different scheduling methods. |
| `learn.html` – QAOA Academy | Lets you experiment with a small graph, change QAOA circuit angles and compare the sampled results with the best possible split. |

## How to Try the Main Demo

1. Open Formation Studio and play the default circle-to-star transition.
2. Point out the total fleet travel and closest-spacing values shown on the page. These values are in design-grid units. Closest spacing means the smallest center-to-center distance between any two drones during the transition.
3. Change the target formation to Heart or try another fleet size. Play the transition again to see how the assignments and measurements change.
4. Open the full Drone Show Planner. Try drawing a shape by clicking points in order, then close the outline and select **Solve show**.
5. Check the transition results, play the show and use **Download plan JSON** to export the plan.

## Where the Quantum Part Is Used

The Formation Studio uses the classical Hungarian algorithm to find a one-to-one assignment that minimizes the total straight-line travel for a transition.

The full planner also includes an option called **Hybrid QAOA · simulated**. QAOA stands for Quantum Approximate Optimization Algorithm. In this project, it is demonstrated through a browser-based circuit simulation. The simulation explores small groups of assignment swaps, while classical code calculates their travel costs and keeps improvements.

The QAOA Academy page gives a smaller example using a graph split into two groups. Changing the circuit angles changes the probability of getting different results.

These are simulations running in the browser; the project does not connect to a real quantum computer. Drone movements and acknowledgements are also simulated. The paths are shown in two dimensions, so this release is for exploring and demonstrating the planning ideas, not for controlling real drones.
