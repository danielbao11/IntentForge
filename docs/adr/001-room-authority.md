# One authority per room

**Decision.** Serialize room mutations through a single SQLite transaction boundary. Use the same HTTP command handlers with Node's built-in SQLite driver locally and SQLite Durable Objects on the target host.

A room holds the accepted head, decisions, source versions, proposals, attendees, sessions and approvals. Ordered events and idempotent responses are durable SQL rows. The room keeps a bounded state snapshot for simple reads. Replacing a snapshot together with the event and response is one transaction. An interrupted response can therefore be retried without repeating the change.

This design favors a small, short-lived demonstration room and inspectable behavior. Rewriting the snapshot increases write volume with room size. The configured caps, retention and cleanup are part of the design. A larger operational service would need normalized storage, separate retention policies and measured load and recovery limits.
