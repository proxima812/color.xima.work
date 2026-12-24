import { crc32 } from "node:zlib";

/**
 * A ZIP archive without compression and with a fixed date, so the same files always give the same bytes
 * on every machine and git can store changes as small deltas.
 */
export function createZip(files: Record<string, Uint8Array>): Buffer {
	const date = 0x21; // 1 January 1980, the earliest a ZIP can hold.
	const parts: Buffer[] = [];
	const directory: Buffer[] = [];
	let offset = 0;

	for (const [path, data] of Object.entries(files)) {
		const name = Buffer.from(path);
		// The fields both headers share: version, flags (UTF-8 names), method, time, date, checksum, sizes, name length.
		const shared = Buffer.alloc(26);
		shared.writeUInt16LE(20, 0);
		shared.writeUInt16LE(0x0800, 2);
		shared.writeUInt16LE(date, 8);
		shared.writeUInt32LE(crc32(data), 10);
		shared.writeUInt32LE(data.length, 14);
		shared.writeUInt32LE(data.length, 18);
		shared.writeUInt16LE(name.length, 22);

		const local = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), shared, name, data]);
		const tail = Buffer.alloc(14);
		tail.writeUInt32LE(offset, 10);
		directory.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00", "latin1"), shared, tail, name]));
		parts.push(local);
		offset += local.length;
	}

	const size = directory.reduce((sum, entry) => sum + entry.length, 0);
	const end = Buffer.alloc(22);
	end.write("PK\x05\x06", "latin1");
	end.writeUInt16LE(directory.length, 8);
	end.writeUInt16LE(directory.length, 10);
	end.writeUInt32LE(size, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...parts, ...directory, end]);
}
