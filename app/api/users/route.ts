import db from "@/db/db";
import { publicUserColumns } from "@/db/types";
import { errorMessage } from "@/lib/server/error-message";
import { withPublic } from "@/lib/server/viewer";

export const dynamic = 'force-dynamic';

export const GET = withPublic(async () => {
  try {
    const users = await db.query.users.findMany({
      columns: publicUserColumns
    });

    return Response.json(
      { users },
      { status: 200 }
    );

  } catch (error) {
    console.error('Error fetching users:', error);
    return Response.json(
      { 
        error: 'Getting users failed',
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});