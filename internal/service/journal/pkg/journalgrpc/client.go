package journalgrpc

import (
	"fmt"

	journalv1 "github.com/alexnesterov/rapidlog-api/api/gen/journal/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

type Client struct {
	journalv1.JournalServiceClient
	conn *grpc.ClientConn
}

func NewClient(addr string, opts ...grpc.DialOption) (*Client, error) {
	opts = append([]grpc.DialOption{
		grpc.WithTransportCredentials(insecure.NewCredentials()),
	}, opts...)

	conn, err := grpc.NewClient(addr, opts...)
	if err != nil {
		return nil, fmt.Errorf("failed to connect to service: %w", err)
	}

	return &Client{
		JournalServiceClient: journalv1.NewJournalServiceClient(conn),
		conn:                 conn,
	}, nil
}

func (c *Client) Close() error {
	return c.conn.Close()
}
