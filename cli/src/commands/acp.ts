/**
 * /acp command - Run as ACP agent server
 */

import type { Command } from "./core/types.js"

export const acpCommand: Command = {
	name: "acp",
	aliases: ["agent"],
	description: "Run KiloCode as an ACP (Agent Client Protocol) agent server",
	usage: "/acp",
	examples: ["/acp"],
	category: "system",
	priority: 5,
	handler: async (context) => {
		const { addMessage } = context

		try {
			// Import the ACP agent server dynamically to avoid bundling issues
			const { runAsAcpAgent } = await import("../../../src/services/acp/AcpAgentServer.js")

			addMessage({
				id: Date.now().toString(),
				type: "system",
				content: "Starting KiloCode as ACP agent server... This will run until interrupted.",
				ts: Date.now(),
			})

			// This will run indefinitely until the process is killed
			await runAsAcpAgent()
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			addMessage({
				id: Date.now().toString(),
				type: "error",
				content: `Failed to start ACP agent server: ${message}`,
				ts: Date.now(),
			})
		}
	},
}
