const { MongoClient } = require("mongodb");

let mongoClient;
let mongoDb;

async function connectToMongo() {
    if (mongoDb) {
        return mongoDb;
    }

    const uri = process.env.MONGODB_URI;
    const dbName = process.env.DB_NAME || "assessment";

    if (!uri) {
        throw new Error("MONGODB_URI is not set in environment");
    }

    mongoClient = new MongoClient(uri, {
        maxPoolSize: 10
    });

    await mongoClient.connect();
    mongoDb = mongoClient.db(dbName);
    return mongoDb;
}

function getDb() {
    if (!mongoDb) {
        throw new Error("MongoDB has not been initialized. Call connectToMongo() first.");
    }
    return mongoDb;
}

function getCollection(collectionName) {
    return getDb().collection(collectionName);
}

module.exports = {
    connectToMongo,
    getDb,
    getCollection
};


